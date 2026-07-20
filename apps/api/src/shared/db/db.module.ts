import { Inject, Module, type OnModuleDestroy } from "@nestjs/common";
import { createDbClient } from "@plataforma/db";
import type { Sql } from "postgres";
import { envODevFallback } from "../env.js";
import { APP_SQL } from "./db.tokens.js";

const APP_DATABASE_URL_DEV =
  "postgres://app_role:app_dev@localhost:5432/alertas";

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
      useFactory: (): Sql =>
        createDbClient(
          envODevFallback("APP_DATABASE_URL", APP_DATABASE_URL_DEV),
        ).sql,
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
