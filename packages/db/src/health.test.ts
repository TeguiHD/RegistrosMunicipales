import { describe, it, expect, afterAll } from "vitest";
import { createDbClient } from "./client.js";
import { checkDbHealth } from "./health.js";
import { requiredTestDatabaseUrl } from "./test-database-url.js";

const url = requiredTestDatabaseUrl("DATABASE_URL");
const { sql, db } = createDbClient(url);

afterAll(async () => {
  await sql.end();
});

describe("checkDbHealth", () => {
  it("conecta y reporta la versión de PostGIS", async () => {
    const result = await checkDbHealth(db);
    expect(result.ok).toBe(true);
    expect(result.postgis).toMatch(/^3\.6/);
  });
});
