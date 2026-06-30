import { describe, it, expect, afterAll } from "vitest";
import { createDbClient } from "./client.js";
import { checkDbHealth } from "./health.js";

const url = process.env.DATABASE_URL ?? "postgres://alertas:alertas_dev@localhost:5432/alertas";
const { sql, db } = createDbClient(url);

afterAll(async () => { await sql.end(); });

describe("checkDbHealth", () => {
  it("conecta y reporta la versión de PostGIS", async () => {
    const result = await checkDbHealth(db);
    expect(result.ok).toBe(true);
    expect(result.postgis).toMatch(/^3\.6/);
  });
});
