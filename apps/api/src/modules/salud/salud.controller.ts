import { Controller, Get, Inject } from "@nestjs/common";
import type { Sql } from "postgres";
import { APP_SQL } from "../../shared/db/index.js";
import { Publico } from "../../shared/http/publico.decorator.js";

@Controller("health")
@Publico()
export class SaludController {
  constructor(@Inject(APP_SQL) private readonly sql: Sql) {}

  @Get()
  health(): { status: "ok" } {
    return { status: "ok" };
  }

  @Get("db")
  async db(): Promise<{ status: "ok" }> {
    const rows = await this.sql`
      SELECT postgis_version() IS NOT NULL AS disponible
    `;
    if (rows[0]?.["disponible"] !== true) {
      throw new Error("PostGIS no está disponible");
    }
    return { status: "ok" };
  }
}
