import { describe, it, expect, afterAll } from "vitest";
import postgres from "postgres";
import { requiredTestDatabaseUrl } from "./test-database-url.js";
import { withTenant } from "./tenant-context.js";

const appUrl = requiredTestDatabaseUrl("APP_DATABASE_URL");
const sql = postgres(appUrl, { max: 5 });
afterAll(async () => {
  await sql.end();
});

describe("withTenant", () => {
  it("fija app.tenant_id dentro de la transacción", async () => {
    const value = await withTenant(sql, "tenant-xyz", async (tx) => {
      const r = await tx`SELECT current_setting('app.tenant_id', true) AS t`;
      return r[0]?.t;
    });
    expect(value).toBe("tenant-xyz");
  });

  it("rechaza un tenantId vacío sin tocar la base de datos", async () => {
    await expect(
      withTenant(sql, "", async () => {
        throw new Error("no debería ejecutarse fn");
      }),
    ).rejects.toThrow(
      "withTenant: tenantId vacío — el contexto de tenant debe venir de una sesión verificada",
    );
  });

  it("rechaza un tenantId de solo espacios en blanco sin tocar la base de datos", async () => {
    await expect(
      withTenant(sql, "   ", async () => {
        throw new Error("no debería ejecutarse fn");
      }),
    ).rejects.toThrow(
      "withTenant: tenantId vacío — el contexto de tenant debe venir de una sesión verificada",
    );
  });
});
