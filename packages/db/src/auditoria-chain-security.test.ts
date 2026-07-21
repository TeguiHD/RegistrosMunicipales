import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { requiredTestDatabaseUrl } from "./test-database-url.js";

const ownerUrl = requiredTestDatabaseUrl("DATABASE_URL");
const ownerSql = postgres(ownerUrl, { max: 2 });

afterAll(async () => {
  await ownerSql.end();
});

describe("seguridad estructural de la cadena de auditoría", () => {
  it("reconcilia exactamente RLS, ACL, funciones y triggers", async () => {
    const policies = await ownerSql`
      SELECT
        tablename,
        policyname,
        permissive,
        roles,
        cmd,
        qual,
        with_check
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename IN (
          'bitacora_auditoria',
          'auditoria_cadena_cabeza'
        )
      ORDER BY tablename, policyname
    `;
    expect(policies).toEqual([
      {
        tablename: "auditoria_cadena_cabeza",
        policyname: "auditoria_head_aislamiento",
        permissive: "PERMISSIVE",
        roles: ["public"],
        cmd: "ALL",
        qual: expect.stringMatching(
          /^\(tenant_id = current_setting\('app\.tenant_id'::text, true\)\)$/,
        ),
        with_check: expect.stringMatching(
          /^\(tenant_id = current_setting\('app\.tenant_id'::text, true\)\)$/,
        ),
      },
      {
        tablename: "bitacora_auditoria",
        policyname: "auditoria_aislamiento",
        permissive: "PERMISSIVE",
        roles: ["public"],
        cmd: "ALL",
        qual: expect.stringMatching(
          /^\(tenant_id = current_setting\('app\.tenant_id'::text, true\)\)$/,
        ),
        with_check: expect.stringMatching(
          /^\(tenant_id = current_setting\('app\.tenant_id'::text, true\)\)$/,
        ),
      },
    ]);

    const aclTablas = await ownerSql`
      SELECT
        tablas.relname,
        COALESCE(roles.rolname, 'PUBLIC') AS rol,
        permisos.privilege_type,
        permisos.is_grantable
      FROM pg_class AS tablas
      CROSS JOIN LATERAL aclexplode(
        COALESCE(
          tablas.relacl,
          acldefault('r', tablas.relowner)
        )
      ) AS permisos
      LEFT JOIN pg_roles AS roles ON roles.oid = permisos.grantee
      WHERE tablas.oid IN (
        'public.bitacora_auditoria'::regclass,
        'public.auditoria_cadena_cabeza'::regclass
      )
        AND permisos.grantee <> tablas.relowner
      ORDER BY tablas.relname, rol, permisos.privilege_type
    `;
    expect(aclTablas).toEqual([
      {
        relname: "auditoria_cadena_cabeza",
        rol: "app_role",
        privilege_type: "SELECT",
        is_grantable: false,
      },
      {
        relname: "bitacora_auditoria",
        rol: "app_role",
        privilege_type: "INSERT",
        is_grantable: false,
      },
      {
        relname: "bitacora_auditoria",
        rol: "app_role",
        privilege_type: "SELECT",
        is_grantable: false,
      },
    ]);

    const aclColumnas = await ownerSql`
      SELECT 1
      FROM pg_attribute
      WHERE attrelid IN (
        'public.bitacora_auditoria'::regclass,
        'public.auditoria_cadena_cabeza'::regclass
      )
        AND attnum > 0
        AND NOT attisdropped
        AND attacl IS NOT NULL
    `;
    expect(aclColumnas).toHaveLength(0);

    const privilegios = await ownerSql`
      SELECT
        has_table_privilege(
          'app_role',
          'public.bitacora_auditoria',
          'SELECT'
        ) AS audit_select,
        has_table_privilege(
          'app_role',
          'public.bitacora_auditoria',
          'INSERT'
        ) AS audit_insert,
        has_table_privilege(
          'app_role',
          'public.bitacora_auditoria',
          'UPDATE, DELETE, TRUNCATE'
        ) AS audit_mutate,
        has_table_privilege(
          'app_role',
          'public.bitacora_auditoria',
          'REFERENCES, TRIGGER'
        ) AS audit_control,
        has_table_privilege(
          'app_role',
          'public.auditoria_cadena_cabeza',
          'SELECT'
        ) AS head_select,
        has_table_privilege(
          'app_role',
          'public.auditoria_cadena_cabeza',
          'INSERT, UPDATE, DELETE, TRUNCATE'
        ) AS head_mutate,
        has_table_privilege(
          'app_role',
          'public.auditoria_cadena_cabeza',
          'REFERENCES, TRIGGER'
        ) AS head_control
    `;
    expect(privilegios[0]).toEqual({
      audit_select: true,
      audit_insert: true,
      audit_mutate: false,
      audit_control: false,
      head_select: true,
      head_mutate: false,
      head_control: false,
    });

    const funciones = await ownerSql`
      SELECT
        funcion.proname,
        funcion.prosecdef,
        funcion.proconfig,
        has_function_privilege(
          'app_role',
          funcion.oid,
          'EXECUTE'
        ) AS app_execute,
        EXISTS (
          SELECT 1
          FROM aclexplode(
            COALESCE(
              funcion.proacl,
              acldefault('f', funcion.proowner)
            )
          ) AS permiso
          WHERE permiso.grantee = 0
            AND permiso.privilege_type = 'EXECUTE'
        ) AS public_execute
      FROM pg_proc AS funcion
      JOIN pg_namespace AS esquema
        ON esquema.oid = funcion.pronamespace
      WHERE esquema.nspname = 'public'
        AND funcion.proname IN (
          'validar_enlace_auditoria',
          'avanzar_cabeza_auditoria'
        )
      ORDER BY funcion.proname
    `;
    expect(funciones).toEqual([
      {
        proname: "avanzar_cabeza_auditoria",
        prosecdef: true,
        proconfig: ["search_path=pg_catalog"],
        app_execute: false,
        public_execute: false,
      },
      {
        proname: "validar_enlace_auditoria",
        prosecdef: true,
        proconfig: ["search_path=pg_catalog"],
        app_execute: false,
        public_execute: false,
      },
    ]);

    const triggers = await ownerSql`
      SELECT
        trigger.tgname,
        trigger.tgenabled,
        pg_get_triggerdef(trigger.oid, true) AS definition
      FROM pg_trigger AS trigger
      WHERE trigger.tgrelid =
            'public.bitacora_auditoria'::regclass
        AND NOT trigger.tgisinternal
        AND trigger.tgname IN (
          'trg_auditoria_validar_enlace',
          'trg_auditoria_avanzar_cabeza'
        )
      ORDER BY trigger.tgname
    `;
    expect(triggers).toHaveLength(2);
    expect(triggers[0]).toMatchObject({
      tgname: "trg_auditoria_avanzar_cabeza",
      tgenabled: "O",
      definition: expect.stringMatching(
        /AFTER INSERT.+bitacora_auditoria.+avanzar_cabeza_auditoria\(\)/,
      ),
    });
    expect(triggers[1]).toMatchObject({
      tgname: "trg_auditoria_validar_enlace",
      tgenabled: "O",
      definition: expect.stringMatching(
        /BEFORE INSERT.+bitacora_auditoria.+validar_enlace_auditoria\(\)/,
      ),
    });
  });
});
