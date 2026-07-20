import { Inject, Module, type OnModuleDestroy } from "@nestjs/common";
import { createDbClient } from "@plataforma/db";
import type { Sql } from "postgres";
import { envODevFallback } from "../env.js";
import { APP_SQL } from "./db.tokens.js";

const APP_DATABASE_URL_DEV =
  "postgres://app_role:app_dev@localhost:5432/alertas";

async function createAppSql(): Promise<Sql> {
  const sql = createDbClient(
    envODevFallback("APP_DATABASE_URL", APP_DATABASE_URL_DEV),
  ).sql;

  try {
    const filas = await sql`
      SELECT
        current_user AS usuario,
        session_user AS usuario_sesion,
        rolsuper,
        rolbypassrls
      FROM pg_roles
      WHERE rolname = current_user
    `;
    const identidad = filas[0] as
      | {
          usuario?: unknown;
          usuario_sesion?: unknown;
          rolsuper?: unknown;
          rolbypassrls?: unknown;
        }
      | undefined;
    const esAppRoleSeguro =
      identidad?.usuario === "app_role" &&
      identidad.usuario_sesion === "app_role" &&
      identidad.rolsuper === false &&
      identidad.rolbypassrls === false;

    if (!esAppRoleSeguro) {
      throw new Error(
        "APP_DATABASE_URL debe autenticar directamente como app_role sin SUPERUSER ni BYPASSRLS",
      );
    }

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
  ],
  exports: [APP_SQL],
})
export class DbModule implements OnModuleDestroy {
  constructor(@Inject(APP_SQL) private readonly sql: Sql) {}

  async onModuleDestroy(): Promise<void> {
    await this.sql.end();
  }
}
