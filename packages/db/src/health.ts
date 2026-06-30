import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

export async function checkDbHealth(db: PostgresJsDatabase): Promise<{ ok: boolean; postgis: string }> {
  const rows = await db.execute(sql`SELECT postgis_version() AS postgis_version`);
  const version = (rows as unknown as Array<{ postgis_version: string }>)[0]?.postgis_version ?? "";
  return { ok: version.length > 0, postgis: version };
}
