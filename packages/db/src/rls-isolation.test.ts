import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { requiredTestDatabaseUrl } from "./test-database-url.js";
import { withTenant } from "./tenant-context.js";

const appUrl = requiredTestDatabaseUrl("APP_DATABASE_URL");
const sql = postgres(appUrl, { max: 5 });

const A = "tenant-a";
const B = "tenant-b";

beforeAll(async () => {
  await withTenant(sql, A, async (tx) => {
    await tx`INSERT INTO departamento (tenant_id, nombre) VALUES (${A}, 'DIDECO A')`;
  });
  await withTenant(sql, B, async (tx) => {
    await tx`INSERT INTO departamento (tenant_id, nombre) VALUES (${B}, 'DIDECO B')`;
  });
});
afterAll(async () => {
  // Limpieza: la suite no debe dejar filas acumulando en la BD compartida de desarrollo.
  await withTenant(sql, A, async (tx) => {
    await tx`DELETE FROM departamento WHERE nombre = 'DIDECO A'`;
  });
  await withTenant(sql, B, async (tx) => {
    await tx`DELETE FROM departamento WHERE nombre = 'DIDECO B'`;
  });
  await sql.end();
});

describe("aislamiento RLS multi-tenant", () => {
  it("el tenant A solo ve sus filas", async () => {
    const rows = await withTenant(
      sql,
      A,
      async (tx) => tx`SELECT nombre FROM departamento`,
    );
    expect(rows.length).toBeGreaterThanOrEqual(1); // mata el pase vacuo: A DEBE ver su propia fila
    expect(rows.every((r) => r.nombre.endsWith("A"))).toBe(true);
    expect(rows.some((r) => r.nombre.endsWith("B"))).toBe(false);
  });

  it("el tenant A no puede insertar filas marcadas como del tenant B (WITH CHECK)", async () => {
    await expect(
      withTenant(sql, A, async (tx) => {
        await tx`INSERT INTO departamento (tenant_id, nombre) VALUES (${B}, 'intruso')`;
      }),
    ).rejects.toThrow(/row-level security/);
  });

  it("sin contexto de tenant no se ve ninguna fila", async () => {
    const rows = await sql`SELECT * FROM departamento`;
    expect(rows.length).toBe(0);
  });
});
