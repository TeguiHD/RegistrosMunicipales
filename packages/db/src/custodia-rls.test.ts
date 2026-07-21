import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { requiredTestDatabaseUrl } from "./test-database-url.js";
import { withTenant } from "./tenant-context.js";

const appUrl = requiredTestDatabaseUrl("APP_DATABASE_URL");
const sql = postgres(appUrl, { max: 5 });

const A = "tenant-cv-a";
const B = "tenant-cv-b";

beforeAll(async () => {
  await withTenant(sql, A, async (tx) => {
    await tx`INSERT INTO marca (tenant_id, nombre) VALUES (${A}, 'TOYOTA-A')`;
  });
  await withTenant(sql, B, async (tx) => {
    await tx`INSERT INTO marca (tenant_id, nombre) VALUES (${B}, 'TOYOTA-B')`;
  });
});
afterAll(async () => {
  await withTenant(sql, A, async (tx) => {
    await tx`DELETE FROM marca WHERE nombre = 'TOYOTA-A'`;
  });
  await withTenant(sql, B, async (tx) => {
    await tx`DELETE FROM marca WHERE nombre = 'TOYOTA-B'`;
  });
  await sql.end();
});

describe("aislamiento RLS de catálogos de custodia", () => {
  it("el tenant A solo ve su marca", async () => {
    const rows = await withTenant(
      sql,
      A,
      async (tx) => tx`SELECT nombre FROM marca`,
    );
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(rows.every((r) => r.nombre.endsWith("A"))).toBe(true);
    expect(rows.some((r) => r.nombre.endsWith("B"))).toBe(false);
  });

  it("A no puede insertar una marca marcada como del tenant B (WITH CHECK)", async () => {
    await expect(
      withTenant(sql, A, async (tx) => {
        await tx`INSERT INTO marca (tenant_id, nombre) VALUES (${B}, 'intruso')`;
      }),
    ).rejects.toThrow(/row-level security/);
  });

  it("sin contexto de tenant no se ve ninguna marca", async () => {
    const rows = await sql`SELECT * FROM marca`;
    expect(rows.length).toBe(0);
  });

  it("el tenant A no puede leer una custodia del tenant B", async () => {
    await withTenant(sql, B, async (tx) => {
      await tx`INSERT INTO custodia (tenant_id, n_ingreso, fecha_ingreso) VALUES (${B}, 999001, now())`;
    });
    const rows = await withTenant(
      sql,
      A,
      async (tx) => tx`SELECT n_ingreso FROM custodia WHERE n_ingreso = 999001`,
    );
    expect(rows.length).toBe(0);
    await withTenant(sql, B, async (tx) => {
      await tx`DELETE FROM custodia WHERE n_ingreso = 999001`;
    });
  });

  it("el tenant A no ve al propietario (PII) del tenant B", async () => {
    const cid = await withTenant(sql, B, async (tx) => {
      const filas =
        await tx`INSERT INTO custodia (tenant_id, n_ingreso, fecha_ingreso) VALUES (${B}, 999200, now()) RETURNING id`;
      const custodiaId = filas[0]?.id as string;
      await tx`INSERT INTO propietario (tenant_id, custodia_id, nombre_cifrado, rut_cifrado, rut_bidx) VALUES (${B}, ${custodiaId}, 'x', 'y', 'z')`;
      return custodiaId;
    });
    const rows = await withTenant(
      sql,
      A,
      async (tx) => tx`SELECT custodia_id FROM propietario`,
    );
    expect(rows.some((r) => r.custodia_id === cid)).toBe(false);
    await withTenant(sql, B, async (tx) => {
      await tx`DELETE FROM propietario WHERE custodia_id = ${cid}`;
    });
    await withTenant(sql, B, async (tx) => {
      await tx`DELETE FROM custodia WHERE n_ingreso = 999200`;
    });
  });

  it("el tenant A no ve items de remate del tenant B", async () => {
    let remateId!: string;
    let custodiaId!: string;
    await withTenant(sql, B, async (tx) => {
      const filasRemate =
        await tx`INSERT INTO remate (tenant_id, nombre) VALUES (${B}, '2° REMATE 2026') RETURNING id`;
      remateId = filasRemate[0]?.id as string;
      const filasCustodia =
        await tx`INSERT INTO custodia (tenant_id, n_ingreso, fecha_ingreso) VALUES (${B}, 999300, now()) RETURNING id`;
      custodiaId = filasCustodia[0]?.id as string;
      await tx`INSERT INTO remate_item (tenant_id, remate_id, custodia_id, n_orden) VALUES (${B}, ${remateId}, ${custodiaId}, 1)`;
    });
    const rows = await withTenant(
      sql,
      A,
      async (tx) => tx`SELECT id FROM remate_item`,
    );
    expect(rows.length).toBe(0);
    await withTenant(sql, B, async (tx) => {
      await tx`DELETE FROM remate_item WHERE remate_id = ${remateId} AND custodia_id = ${custodiaId}`;
      await tx`DELETE FROM custodia WHERE id = ${custodiaId}`;
      await tx`DELETE FROM remate WHERE id = ${remateId}`;
    });
  });
});
