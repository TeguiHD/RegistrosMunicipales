import postgres, { type Sql } from "postgres";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";

export function createDbClient(connectionString: string): { sql: Sql; db: PostgresJsDatabase } {
  const sql = postgres(connectionString, { max: 10 });
  const db = drizzle({ client: sql });
  return { sql, db };
}
