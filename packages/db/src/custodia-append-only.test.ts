import { describe, it, expect, afterAll } from "vitest";
import postgres from "postgres";
import { requiredTestDatabaseUrl } from "./test-database-url.js";
import { withTenant } from "./tenant-context.js";

// Regresión del criterio de cierre de Task 5: "UPDATE/DELETE sobre el historial
// de custodia deben fallar a nivel de BD". Dos defensas independientes, igual
// que bitacora_auditoria (9002 / auditoria-append-only.test.ts): (1) capa de
// permisos — app_role no tiene UPDATE/DELETE (REVOKE en 9005), por lo que el
// intento nunca llega a disparar el trigger y Postgres corta con "permission
// denied"; (2) capa de trigger — incluso el owner (con privilegio pleno) es
// rechazado por trg_historial_append_only con el mensaje "append-only". Un
// solo test con app_role NO puede observar el mensaje del trigger: el chequeo
// de privilegios ocurre antes de evaluar cualquier trigger de fila.
const appUrl = requiredTestDatabaseUrl("APP_DATABASE_URL");
const ownerUrl = requiredTestDatabaseUrl("DATABASE_URL");
const sql = postgres(appUrl, { max: 5 });
const ownerSql = postgres(ownerUrl, { max: 5 });
const T = "tenant-hist";

afterAll(async () => {
  await sql.end();
  await ownerSql.end();
});

// El historial no se puede borrar (ese es el punto): la verificación de la
// capa de trigger corre dentro de una transacción que SIEMPRE se revierte.
const ROLLBACK = new Error("rollback-intencional");
async function enTransaccionConRollback(
  pool: postgres.Sql,
  fn: (tx: postgres.TransactionSql) => Promise<void>,
): Promise<void> {
  try {
    await pool.begin(async (tx) => {
      await fn(tx);
      throw ROLLBACK;
    });
  } catch (error) {
    if (error !== ROLLBACK) throw error;
  }
}

describe("custodia_estado_historial es append-only", () => {
  it("capa de permisos: permite INSERT vía app_role pero rechaza UPDATE y DELETE (REVOKE de 9005)", async () => {
    const cid = await withTenant(sql, T, async (tx) => {
      const filas =
        await tx`INSERT INTO custodia (tenant_id, n_ingreso, fecha_ingreso) VALUES (${T}, 999100, now()) RETURNING id`;
      const custodiaId = filas[0]?.id as string;
      await tx`INSERT INTO custodia_estado_historial (tenant_id, custodia_id, estado) VALUES (${T}, ${custodiaId}, 'ingresado')`;
      return custodiaId;
    });

    await expect(
      withTenant(sql, T, async (tx) => {
        await tx`UPDATE custodia_estado_historial SET estado = 'entregado' WHERE custodia_id = ${cid}`;
      }),
    ).rejects.toThrow(/permission denied|permiso denegado/i);

    await expect(
      withTenant(sql, T, async (tx) => {
        await tx`DELETE FROM custodia_estado_historial WHERE custodia_id = ${cid}`;
      }),
    ).rejects.toThrow(/permission denied|permiso denegado/i);

    // Limpieza de la custodia (el historial no se puede borrar; se deja en la BD de dev).
    await withTenant(sql, T, async (tx) => {
      await tx`DELETE FROM custodia WHERE n_ingreso = 999100`;
    });
  });

  it("capa de trigger: incluso el owner (con privilegio pleno) es rechazado en UPDATE y DELETE", async () => {
    await enTransaccionConRollback(ownerSql, async (tx) => {
      const filas =
        await tx`INSERT INTO custodia (tenant_id, n_ingreso, fecha_ingreso) VALUES (${T}, 999101, now()) RETURNING id`;
      const custodiaId = filas[0]?.id as string;
      await tx`INSERT INTO custodia_estado_historial (tenant_id, custodia_id, estado) VALUES (${T}, ${custodiaId}, 'ingresado')`;

      let rechazoUpdate: unknown;
      try {
        await tx.savepoint(async (sp) => {
          await sp`UPDATE custodia_estado_historial SET estado = 'entregado' WHERE custodia_id = ${custodiaId}`;
        });
      } catch (error) {
        rechazoUpdate = error;
      }
      expect(String(rechazoUpdate)).toMatch(/append-only/);

      let rechazoDelete: unknown;
      try {
        await tx.savepoint(async (sp) => {
          await sp`DELETE FROM custodia_estado_historial WHERE custodia_id = ${custodiaId}`;
        });
      } catch (error) {
        rechazoDelete = error;
      }
      expect(String(rechazoDelete)).toMatch(/append-only/);

      // La fila sigue intacta tras ambos intentos rechazados.
      const rows =
        await tx`SELECT estado FROM custodia_estado_historial WHERE custodia_id = ${custodiaId}`;
      expect(rows.length).toBe(1);
      expect(rows[0]?.estado).toBe("ingresado");
    });
  });
});
