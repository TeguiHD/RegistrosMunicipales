import { Controller, Get } from "@nestjs/common";
import { createDbClient, checkDbHealth } from "@plataforma/db";

@Controller("health")
export class SaludController {
  @Get()
  health(): { status: "ok" } {
    return { status: "ok" };
  }

  @Get("db")
  async db(): Promise<{ status: "ok"; postgis: string }> {
    const url = process.env["DATABASE_URL"] ?? "postgres://alertas:alertas_dev@localhost:5432/alertas";
    const { sql, db } = createDbClient(url);
    try {
      const r = await checkDbHealth(db);
      return { status: "ok", postgis: r.postgis };
    } finally {
      await sql.end();
    }
  }
}
