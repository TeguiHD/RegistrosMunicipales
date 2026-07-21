import { describe, it, expect, afterAll } from "vitest";
import postgres from "postgres";
import { requiredTestDatabaseUrl } from "./test-database-url.js";
import { withTenant } from "./tenant-context.js";

// Regresión del criterio de cierre de SP-1: "UPDATE/DELETE sobre la tabla de
// auditoría deben fallar a nivel de BD". Hay DOS defensas independientes y
// esta suite cubre ambas: (1) capa de permisos — app_role no tiene
// UPDATE/DELETE/TRUNCATE (REVOKE en 9002); (2) capa de trigger — incluso un
// rol CON el privilegio (el owner) es rechazado por trg_auditoria_append_only.
// Si alguien altera 9002, alguna de las dos se pone roja.
const appUrl = requiredTestDatabaseUrl("APP_DATABASE_URL");
const ownerUrl = requiredTestDatabaseUrl("DATABASE_URL");
const sql = postgres(appUrl, { max: 5 });
const ownerSql = postgres(ownerUrl, { max: 5 });

const TENANT = "test-append-only";

afterAll(async () => {
  await sql.end();
  await ownerSql.end();
});

// Las filas de bitácora no se pueden borrar (ese es el punto), así que la
// verificación del trigger corre dentro de una transacción que SIEMPRE se
// revierte: la fila de prueba existe mientras se ejercita el trigger y
// desaparece con el rollback.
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

describe("bitácora de auditoría append-only", () => {
  it("capa de permisos: app_role no puede UPDATE ni DELETE (REVOKE de 9002)", async () => {
    // El chequeo de privilegios ocurre antes de ejecutar: no hace falta fila.
    await expect(
      sql`UPDATE bitacora_auditoria SET accion = 'alterada' WHERE tenant_id = ${TENANT}`,
    ).rejects.toThrow(/permission denied|permiso denegado/i);
    await expect(
      sql`DELETE FROM bitacora_auditoria WHERE tenant_id = ${TENANT}`,
    ).rejects.toThrow(/permission denied|permiso denegado/i);
  });

  it("capa de trigger: incluso el owner (con privilegio) es rechazado en UPDATE", async () => {
    await enTransaccionConRollback(ownerSql, async (tx) => {
      await tx`SELECT set_config('app.tenant_id', ${TENANT}, true)`;
      await tx`
        INSERT INTO bitacora_auditoria (
          tenant_id, actor_id, accion, recurso, hash_version, hash
        )
        VALUES (
          ${TENANT}, 'actor-test', 'prueba', 'test', 2, ${"1".repeat(64)}
        )
      `;

      // El UPDATE debe fallar sobre una fila REAL (con 0 filas el trigger de
      // fila no dispara y el caso pasaría vacuamente). SAVEPOINT para que el
      // error no aborte la transacción exterior.
      let rechazo: unknown;
      try {
        await tx.savepoint(async (sp) => {
          await sp`UPDATE bitacora_auditoria SET accion = 'alterada' WHERE tenant_id = ${TENANT}`;
        });
      } catch (error) {
        rechazo = error;
      }
      expect(String(rechazo)).toMatch(/append-only/);

      // La fila sigue intacta tras el intento.
      const rows =
        await tx`SELECT accion FROM bitacora_auditoria WHERE tenant_id = ${TENANT}`;
      expect(rows.length).toBe(1);
      expect(rows[0]?.accion).toBe("prueba");
    });
  });

  it("capa de trigger: incluso el owner (con privilegio) es rechazado en DELETE", async () => {
    await enTransaccionConRollback(ownerSql, async (tx) => {
      await tx`SELECT set_config('app.tenant_id', ${TENANT}, true)`;
      await tx`
        INSERT INTO bitacora_auditoria (
          tenant_id, actor_id, accion, recurso, hash_version, hash
        )
        VALUES (
          ${TENANT}, 'actor-test', 'prueba', 'test', 2, ${"2".repeat(64)}
        )
      `;

      let rechazo: unknown;
      try {
        await tx.savepoint(async (sp) => {
          await sp`DELETE FROM bitacora_auditoria WHERE tenant_id = ${TENANT}`;
        });
      } catch (error) {
        rechazo = error;
      }
      expect(String(rechazo)).toMatch(/append-only/);

      const rows = await tx`
        SELECT hash FROM bitacora_auditoria WHERE tenant_id = ${TENANT}
      `;
      expect(rows.length).toBe(1);
    });
  });

  it("TRUNCATE denegado para app_role (REVOKE explícito; no dispara triggers de fila)", async () => {
    await expect(sql`TRUNCATE bitacora_auditoria`).rejects.toThrow(
      /permission denied|permiso denegado/i,
    );
  });

  it("los rollbacks no dejaron residuos del tenant de prueba", async () => {
    const desdeApp = await withTenant(
      sql,
      TENANT,
      async (tx) => tx`SELECT id FROM bitacora_auditoria`,
    );
    expect(desdeApp.length).toBe(0);
    const desdeOwner =
      await ownerSql`SELECT id FROM bitacora_auditoria WHERE tenant_id = ${TENANT}`;
    expect(desdeOwner.length).toBe(0);
  });
});
