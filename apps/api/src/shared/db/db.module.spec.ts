import { afterAll, describe, expect, it } from "vitest";
import { Test, type TestingModule } from "@nestjs/testing";
import { withTenant } from "@plataforma/db";
import type { Sql } from "postgres";
import { APP_SQL, DbModule } from "./index.js";
import {
  assertSafeAppDatabaseUrl,
  assertSafeAppRoleIdentity,
} from "./db.module.js";

let moduleRef: TestingModule | undefined;

afterAll(async () => {
  await moduleRef?.close();
});

describe("DbModule", () => {
  it("provee app_role sin BYPASSRLS y mantiene el aislamiento por tenant", async () => {
    moduleRef = await Test.createTestingModule({
      imports: [DbModule],
    }).compile();
    const sql = moduleRef.get<Sql>(APP_SQL);
    const tenantId = `tenant-db-module-${Date.now()}`;
    const nombre = `ZZ-DBMOD-${Date.now()}`;

    const searchPath = await sql`SHOW search_path`;
    expect(searchPath[0]?.["search_path"]).toBe("pg_catalog, public");

    const identidad = await sql`
      SELECT
        current_user AS usuario,
        session_user AS usuario_sesion,
        rolsuper,
        rolbypassrls,
        rolcreatedb,
        rolcreaterole,
        rolreplication,
        current_setting('session_replication_role') = 'origin'
          AS replication_role_seguro,
        current_setting('row_security') = 'on'
          AS row_security_activo,
        current_setting('client_encoding') = 'UTF8'
          AS client_encoding_seguro,
        current_setting('default_transaction_read_only') = 'off'
          AS transacciones_escritura_habilitada,
        EXISTS (
          SELECT 1
          FROM pg_roles AS destino
          WHERE destino.rolname <> current_user
            AND pg_has_role(current_user, destino.oid, 'MEMBER')
        ) AS pertenece_a_otro_rol,
        EXISTS (
          SELECT 1
          FROM pg_class AS objeto
          JOIN pg_namespace AS esquema
            ON esquema.oid = objeto.relnamespace
          WHERE objeto.relowner = actual.oid
            AND esquema.nspname <> 'information_schema'
            AND esquema.nspname !~ '^pg_'
        ) OR EXISTS (
          SELECT 1
          FROM pg_namespace AS esquema
          WHERE esquema.nspowner = actual.oid
            AND esquema.nspname <> 'information_schema'
            AND esquema.nspname !~ '^pg_'
        ) AS posee_objetos_persistentes,
        EXISTS (
          SELECT 1
          FROM pg_namespace AS esquema
          WHERE esquema.nspname <> 'information_schema'
            AND esquema.nspname !~ '^pg_'
            AND has_schema_privilege(
              current_user,
              esquema.oid,
              'CREATE'
            )
        ) AS puede_crear_en_esquema_usuario
        ,
        actual.oid = base.datdba AS posee_database_actual,
        has_database_privilege(
          current_user,
          base.oid,
          'CREATE'
        ) AS puede_crear_en_database_actual,
        has_database_privilege(
          current_user,
          base.oid,
          'TEMPORARY'
        ) AS puede_crear_temporales_en_database_actual,
        EXISTS (
          SELECT 1
          FROM pg_class AS tabla_identidad
          JOIN pg_namespace AS esquema_identidad
            ON esquema_identidad.oid = tabla_identidad.relnamespace
          WHERE esquema_identidad.nspname = 'public'
            AND tabla_identidad.relkind IN ('r', 'p')
            AND tabla_identidad.relname IN (
              'user',
              'session',
              'account',
              'verification',
              'organization',
              'member',
              'invitation'
            )
            AND (
              has_table_privilege(
                current_user,
                tabla_identidad.oid,
                'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER'
              )
              OR has_any_column_privilege(
                current_user,
                tabla_identidad.oid,
                'SELECT, INSERT, UPDATE, REFERENCES'
              )
            )
        ) AS accede_identidad_sin_rls,
        EXISTS (
          SELECT 1
          FROM pg_proc AS funcion
          JOIN pg_namespace AS esquema_funcion
            ON esquema_funcion.oid = funcion.pronamespace
          WHERE funcion.prosecdef
            AND esquema_funcion.nspname <> 'information_schema'
            AND esquema_funcion.nspname !~ '^pg_'
            AND has_function_privilege(
              current_user,
              funcion.oid,
              'EXECUTE'
            )
            AND NOT EXISTS (
              SELECT 1
              FROM pg_depend AS dependencia
              JOIN pg_extension AS extension_permitida
                ON extension_permitida.oid = dependencia.refobjid
              WHERE dependencia.classid = 'pg_proc'::regclass
                AND dependencia.objid = funcion.oid
                AND dependencia.refclassid = 'pg_extension'::regclass
                AND dependencia.deptype = 'e'
                AND extension_permitida.extname IN (
                  'postgis',
                  'postgis_raster',
                  'postgis_topology',
                  'pgcrypto'
                )
            )
        ) AS ejecuta_security_definer_no_permitida
      FROM pg_roles AS actual
      CROSS JOIN pg_database AS base
      WHERE actual.rolname = current_user
        AND base.datname = current_database()
    `;
    expect(identidad[0]).toMatchObject({
      usuario: "app_role",
      usuario_sesion: "app_role",
      rolsuper: false,
      rolbypassrls: false,
      rolcreatedb: false,
      rolcreaterole: false,
      rolreplication: false,
      replication_role_seguro: true,
      row_security_activo: true,
      client_encoding_seguro: true,
      transacciones_escritura_habilitada: true,
      pertenece_a_otro_rol: false,
      posee_objetos_persistentes: false,
      puede_crear_en_esquema_usuario: false,
      posee_database_actual: false,
      puede_crear_en_database_actual: false,
      puede_crear_temporales_en_database_actual: false,
      accede_identidad_sin_rls: false,
      ejecuta_security_definer_no_permitida: false,
    });

    try {
      await withTenant(sql, tenantId, async (tx) => {
        await tx`
          INSERT INTO marca (tenant_id, nombre)
          VALUES (${tenantId}, ${nombre})
        `;
      });

      const filasPropias = await withTenant(
        sql,
        tenantId,
        async (tx) => tx`SELECT nombre FROM marca WHERE nombre = ${nombre}`,
      );
      expect(filasPropias).toHaveLength(1);

      const sinContexto = await sql`
        SELECT nombre
        FROM marca
        WHERE nombre = ${nombre}
      `;
      expect(sinContexto).toHaveLength(0);

      const otroTenant = await withTenant(
        sql,
        `${tenantId}-otro`,
        async (tx) => tx`SELECT nombre FROM marca WHERE nombre = ${nombre}`,
      );
      expect(otroTenant).toHaveLength(0);
    } finally {
      await withTenant(sql, tenantId, async (tx) => {
        await tx`DELETE FROM marca WHERE nombre = ${nombre}`;
      });
    }
  });

  it("falla cerrado si APP_DATABASE_URL apunta a un rol privilegiado", async () => {
    const appDatabaseUrlOriginal = process.env["APP_DATABASE_URL"];
    const ownerUrl = process.env["DATABASE_URL"];
    if (!ownerUrl) throw new Error("DATABASE_URL es obligatoria en este test");
    process.env["APP_DATABASE_URL"] = ownerUrl;

    try {
      await expect(
        Test.createTestingModule({ imports: [DbModule] }).compile(),
      ).rejects.toThrow(/APP_DATABASE_URL.*app_role/i);
    } finally {
      if (appDatabaseUrlOriginal === undefined) {
        delete process.env["APP_DATABASE_URL"];
      } else {
        process.env["APP_DATABASE_URL"] = appDatabaseUrlOriginal;
      }
    }
  });

  it.each([
    "postgres://app_role:secret@localhost/db?search_path=public",
    "postgres://app_role:secret@localhost/db?options=-csearch_path%3Dpublic",
    "postgres://app_role:secret@localhost/db?database=produccion",
    "postgres://app_role:secret@localhost/db?USER=owner",
  ])("rechaza parámetros que podrían sombrear el preflight: %s", (url) => {
    expect(() => assertSafeAppDatabaseUrl(url)).toThrow(/sobrescribir/i);
  });

  it("rechaza cualquier membresía aunque el otro rol no sea privilegiado", () => {
    expect(() =>
      assertSafeAppRoleIdentity({
        usuario: "app_role",
        usuario_sesion: "app_role",
        rolsuper: false,
        rolbypassrls: false,
        rolcreatedb: false,
        rolcreaterole: false,
        rolreplication: false,
        replication_role_seguro: true,
        row_security_activo: true,
        client_encoding_seguro: true,
        transacciones_escritura_habilitada: true,
        pertenece_a_otro_rol: true,
        posee_objetos_persistentes: false,
        puede_crear_en_esquema_usuario: false,
        posee_database_actual: false,
        puede_crear_en_database_actual: false,
        puede_crear_temporales_en_database_actual: false,
        accede_identidad_sin_rls: false,
        ejecuta_security_definer_no_permitida: false,
      }),
    ).toThrow(/membresías/i);
  });

  it.each([
    { rolreplication: true },
    { rolcreatedb: true },
    { rolcreaterole: true },
    { replication_role_seguro: false },
    { row_security_activo: false },
    { client_encoding_seguro: false },
    { transacciones_escritura_habilitada: false },
    { posee_objetos_persistentes: true },
    { puede_crear_en_esquema_usuario: true },
    { posee_database_actual: true },
    { puede_crear_en_database_actual: true },
    { puede_crear_temporales_en_database_actual: true },
    { accede_identidad_sin_rls: true },
    { ejecuta_security_definer_no_permitida: true },
  ])("rechaza privilegio o ownership inesperado: %o", (cambio) => {
    expect(() =>
      assertSafeAppRoleIdentity({
        usuario: "app_role",
        usuario_sesion: "app_role",
        rolsuper: false,
        rolbypassrls: false,
        rolcreatedb: false,
        rolcreaterole: false,
        rolreplication: false,
        replication_role_seguro: true,
        row_security_activo: true,
        client_encoding_seguro: true,
        transacciones_escritura_habilitada: true,
        pertenece_a_otro_rol: false,
        posee_objetos_persistentes: false,
        puede_crear_en_esquema_usuario: false,
        posee_database_actual: false,
        puede_crear_en_database_actual: false,
        puede_crear_temporales_en_database_actual: false,
        accede_identidad_sin_rls: false,
        ejecuta_security_definer_no_permitida: false,
        ...cambio,
      }),
    ).toThrow(/privilegios administrativos|ownership|CREATE|TEMPORARY/i);
  });
});
