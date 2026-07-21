import { Inject, Module, type OnModuleDestroy } from "@nestjs/common";
import { assertRuntimePostgresConnectionUrl } from "@plataforma/db";
import postgres, { type Sql } from "postgres";
import { envODevFallback } from "../env.js";
import { APP_SQL } from "./db.tokens.js";
import { TenantUnitOfWork } from "./tenant-unit-of-work.js";

const APP_DATABASE_URL_DEV =
  "postgres://app_role:app_dev@localhost:5432/alertas";

interface AppRoleIdentity {
  usuario?: unknown;
  usuario_sesion?: unknown;
  rolsuper?: unknown;
  rolbypassrls?: unknown;
  rolcreatedb?: unknown;
  rolcreaterole?: unknown;
  rolreplication?: unknown;
  replication_role_seguro?: unknown;
  row_security_activo?: unknown;
  client_encoding_seguro?: unknown;
  transacciones_escritura_habilitada?: unknown;
  pertenece_a_otro_rol?: unknown;
  posee_objetos_persistentes?: unknown;
  puede_crear_en_esquema_usuario?: unknown;
  posee_database_actual?: unknown;
  puede_crear_en_database_actual?: unknown;
  puede_crear_temporales_en_database_actual?: unknown;
  accede_identidad_sin_rls?: unknown;
  ejecuta_security_definer_no_permitida?: unknown;
}

export function assertSafeAppRoleIdentity(
  identidad: AppRoleIdentity | undefined,
): void {
  const esAppRoleSeguro =
    identidad?.usuario === "app_role" &&
    identidad.usuario_sesion === "app_role" &&
    identidad.rolsuper === false &&
    identidad.rolbypassrls === false &&
    identidad.rolcreatedb === false &&
    identidad.rolcreaterole === false &&
    identidad.rolreplication === false &&
    identidad.replication_role_seguro === true &&
    identidad.row_security_activo === true &&
    identidad.client_encoding_seguro === true &&
    identidad.transacciones_escritura_habilitada === true &&
    identidad.pertenece_a_otro_rol === false &&
    identidad.posee_objetos_persistentes === false &&
    identidad.puede_crear_en_esquema_usuario === false &&
    identidad.posee_database_actual === false &&
    identidad.puede_crear_en_database_actual === false &&
    identidad.puede_crear_temporales_en_database_actual === false &&
    identidad.accede_identidad_sin_rls === false &&
    identidad.ejecuta_security_definer_no_permitida === false;

  if (!esAppRoleSeguro) {
    throw new Error(
      "APP_DATABASE_URL debe usar app_role con GUC seguras, sin privilegios administrativos, membresías, ownership, CREATE/TEMPORARY, acceso a identidad ni SECURITY DEFINER",
    );
  }
}

export function assertSafeAppDatabaseUrl(value: string): void {
  assertRuntimePostgresConnectionUrl(value, "APP_DATABASE_URL");
}

async function createAppSql(): Promise<Sql> {
  const appDatabaseUrl = envODevFallback(
    "APP_DATABASE_URL",
    APP_DATABASE_URL_DEV,
  );
  assertSafeAppDatabaseUrl(appDatabaseUrl);
  const sql = postgres(appDatabaseUrl, {
    max: 10,
    // Un ALTER ROLE app_role SET search_path no puede sombrear catálogos ni
    // tablas de dominio en ninguna conexión nueva del pool.
    connection: { search_path: "pg_catalog, public" },
  });

  try {
    const filas = await sql.begin(async (tx) => {
      // Defensa adicional para el propio preflight: no depende del orden de
      // search_path recibido durante el handshake.
      await tx`SET LOCAL search_path = pg_catalog`;
      return tx`
      SELECT
        current_user AS usuario,
        session_user AS usuario_sesion,
        rolsuper,
        rolbypassrls,
        rolcreatedb,
        rolcreaterole,
        rolreplication,
        pg_catalog.current_setting('session_replication_role') = 'origin'
          AS replication_role_seguro,
        pg_catalog.current_setting('row_security') = 'on'
          AS row_security_activo,
        pg_catalog.current_setting('client_encoding') = 'UTF8'
          AS client_encoding_seguro,
        pg_catalog.current_setting('default_transaction_read_only') = 'off'
          AS transacciones_escritura_habilitada,
        EXISTS (
          SELECT 1
          FROM pg_catalog.pg_roles AS destino
          WHERE destino.rolname <> current_user
            AND pg_catalog.pg_has_role(
              current_user,
              destino.oid,
              'MEMBER'
            )
        ) AS pertenece_a_otro_rol,
        EXISTS (
          SELECT 1
          FROM pg_catalog.pg_class AS objeto
          JOIN pg_catalog.pg_namespace AS esquema
            ON esquema.oid = objeto.relnamespace
          WHERE objeto.relowner = actual.oid
            AND esquema.nspname <> 'information_schema'
            AND esquema.nspname !~ '^pg_'
        ) OR EXISTS (
          SELECT 1
          FROM pg_catalog.pg_namespace AS esquema
          WHERE esquema.nspowner = actual.oid
            AND esquema.nspname <> 'information_schema'
            AND esquema.nspname !~ '^pg_'
        ) AS posee_objetos_persistentes,
        EXISTS (
          SELECT 1
          FROM pg_catalog.pg_namespace AS esquema
          WHERE esquema.nspname <> 'information_schema'
            AND esquema.nspname !~ '^pg_'
            AND pg_catalog.has_schema_privilege(
              current_user,
              esquema.oid,
              'CREATE'
            )
        ) AS puede_crear_en_esquema_usuario
        ,
        actual.oid = base.datdba AS posee_database_actual,
        pg_catalog.has_database_privilege(
          current_user,
          base.oid,
          'CREATE'
        ) AS puede_crear_en_database_actual,
        pg_catalog.has_database_privilege(
          current_user,
          base.oid,
          'TEMPORARY'
        ) AS puede_crear_temporales_en_database_actual,
        EXISTS (
          SELECT 1
          FROM pg_catalog.pg_class AS tabla_identidad
          JOIN pg_catalog.pg_namespace AS esquema_identidad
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
              pg_catalog.has_table_privilege(
                current_user,
                tabla_identidad.oid,
                'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER'
              )
              OR pg_catalog.has_any_column_privilege(
                current_user,
                tabla_identidad.oid,
                'SELECT, INSERT, UPDATE, REFERENCES'
              )
            )
        ) AS accede_identidad_sin_rls,
        EXISTS (
          SELECT 1
          FROM pg_catalog.pg_proc AS funcion
          JOIN pg_catalog.pg_namespace AS esquema_funcion
            ON esquema_funcion.oid = funcion.pronamespace
          WHERE funcion.prosecdef
            AND esquema_funcion.nspname <> 'information_schema'
            AND esquema_funcion.nspname !~ '^pg_'
            AND pg_catalog.has_function_privilege(
              current_user,
              funcion.oid,
              'EXECUTE'
            )
            AND NOT EXISTS (
              SELECT 1
              FROM pg_catalog.pg_depend AS dependencia
              JOIN pg_catalog.pg_extension AS extension_permitida
                ON extension_permitida.oid = dependencia.refobjid
              WHERE dependencia.classid =
                    'pg_catalog.pg_proc'::pg_catalog.regclass
                AND dependencia.objid = funcion.oid
                AND dependencia.refclassid =
                    'pg_catalog.pg_extension'::pg_catalog.regclass
                AND dependencia.deptype = 'e'
                AND extension_permitida.extname IN (
                  'postgis',
                  'postgis_raster',
                  'postgis_topology',
                  'pgcrypto'
                )
            )
        ) AS ejecuta_security_definer_no_permitida
      FROM pg_catalog.pg_roles AS actual
      CROSS JOIN pg_catalog.pg_database AS base
      WHERE actual.rolname = current_user
        AND base.datname = current_database()
      `;
    });
    assertSafeAppRoleIdentity(filas[0] as AppRoleIdentity | undefined);

    return sql;
  } catch (error) {
    await sql.end({ timeout: 1 });
    throw error;
  }
}

/**
 * Pool exclusivo para datos de dominio.
 *
 * Debe conectarse como app_role (sin BYPASSRLS); la conexión owner
 * DATABASE_URL queda reservada para Better Auth y migraciones.
 */
@Module({
  providers: [
    {
      provide: APP_SQL,
      useFactory: createAppSql,
    },
    TenantUnitOfWork,
  ],
  exports: [APP_SQL, TenantUnitOfWork],
})
export class DbModule implements OnModuleDestroy {
  constructor(@Inject(APP_SQL) private readonly sql: Sql) {}

  async onModuleDestroy(): Promise<void> {
    await this.sql.end();
  }
}
