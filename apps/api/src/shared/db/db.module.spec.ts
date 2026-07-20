import { afterAll, describe, expect, it } from "vitest";
import { Test, type TestingModule } from "@nestjs/testing";
import { withTenant } from "@plataforma/db";
import type { Sql } from "postgres";
import { APP_SQL, DbModule } from "./index.js";

let moduleRef: TestingModule | undefined;

afterAll(async () => {
  await moduleRef?.close();
});

describe("DbModule", () => {
  it("provee app_role sin BYPASSRLS y mantiene el aislamiento por tenant", async () => {
    moduleRef = await Test.createTestingModule({ imports: [DbModule] }).compile();
    const sql = moduleRef.get<Sql>(APP_SQL);
    const tenantId = `tenant-db-module-${Date.now()}`;
    const nombre = `ZZ-DBMOD-${Date.now()}`;

    const identidad = await sql`
      SELECT current_user AS usuario, rolbypassrls
      FROM pg_roles
      WHERE rolname = current_user
    `;
    expect(identidad[0]).toMatchObject({
      usuario: "app_role",
      rolbypassrls: false,
    });

    try {
      await withTenant(sql, tenantId, async (tx) => {
        await tx`
          INSERT INTO marca (tenant_id, nombre)
          VALUES (${tenantId}, ${nombre})
        `;
      });

      const filasPropias = await withTenant(sql, tenantId, async (tx) =>
        tx`SELECT nombre FROM marca WHERE nombre = ${nombre}`,
      );
      expect(filasPropias).toHaveLength(1);

      const sinContexto = await sql`
        SELECT nombre
        FROM marca
        WHERE nombre = ${nombre}
      `;
      expect(sinContexto).toHaveLength(0);

      const otroTenant = await withTenant(sql, `${tenantId}-otro`, async (tx) =>
        tx`SELECT nombre FROM marca WHERE nombre = ${nombre}`,
      );
      expect(otroTenant).toHaveLength(0);
    } finally {
      await withTenant(sql, tenantId, async (tx) => {
        await tx`DELETE FROM marca WHERE nombre = ${nombre}`;
      });
    }
  });
});
