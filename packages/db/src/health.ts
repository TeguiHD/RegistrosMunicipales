import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

export async function checkDbHealth(db: PostgresJsDatabase): Promise<{ ok: boolean; postgis: string }> {
  const rows = await db.execute(sql`SELECT postgis_version() AS postgis_version`);
  const raw = rows as unknown;
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error("checkDbHealth: forma de resultado inesperada de db.execute");
  }
  const version = (raw[0] as { postgis_version: string }).postgis_version ?? "";
  return { ok: version.length > 0, postgis: version };
}
