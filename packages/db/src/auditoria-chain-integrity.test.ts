import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import postgres, { type TransactionSql } from "postgres";
import { requiredTestDatabaseUrl } from "./test-database-url.js";
import { withTenant } from "./tenant-context.js";

const appUrl = requiredTestDatabaseUrl("APP_DATABASE_URL");
const sql = postgres(appUrl, { max: 5 });
const ROLLBACK = new Error("rollback-intencional");

afterAll(async () => {
  await sql.end();
});

async function conRollback(
  tenantId: string,
  fn: (tx: TransactionSql) => Promise<void>,
): Promise<void> {
  try {
    await withTenant(sql, tenantId, async (tx) => {
      await fn(tx as unknown as TransactionSql);
      throw ROLLBACK;
    });
  } catch (error) {
    if (error !== ROLLBACK) throw error;
  }
}

describe("enforcement de la cadena de auditoría", () => {
  it("mantiene un único head y rechaza génesis o forks directos", async () => {
    const tenantId = `test-audit-constraints-${randomUUID()}`;
    const genesis = "1".repeat(64);
    const sucesor = "2".repeat(64);

    await conRollback(tenantId, async (tx) => {
      await expect(
        tx.savepoint(async (sp) => {
          await sp`
            INSERT INTO bitacora_auditoria (
              tenant_id, actor_id, accion, recurso, hash_version, hash
            )
            VALUES (
              ${tenantId}, 'actor-test', 'version-antigua', 'test', 1,
              ${"9".repeat(64)}
            )
          `;
        }),
      ).rejects.toThrow(/hash_version 2|versión 2|version 2/i);

      for (const actorNoCanonico of [
        " actor-test ",
        "\tactor-test\t",
        "\u00a0actor-test\u00a0",
        "\ufeffactor-test\ufeff",
      ]) {
        await expect(
          tx.savepoint(async (sp) => {
            await sp`
              INSERT INTO bitacora_auditoria (
                tenant_id, actor_id, accion, recurso, hash_version, hash
              )
              VALUES (
                ${tenantId}, ${actorNoCanonico}, 'no-canonico', 'test', 2,
                ${"8".repeat(64)}
              )
            `;
          }),
        ).rejects.toThrow(/check|constraint|restricción/i);
      }

      await expect(
        tx.savepoint(async (sp) => {
          await sp`
            INSERT INTO bitacora_auditoria (
              tenant_id, actor_id, accion, recurso, hash_version, hash
            )
            VALUES (
              ${tenantId}, 'actor-test', 'malformado', 'test', 2, 'no-sha'
            )
          `;
        }),
      ).rejects.toThrow(/check|constraint|restricción/i);

      await expect(
        tx.savepoint(async (sp) => {
          await sp`
            INSERT INTO bitacora_auditoria (
              tenant_id, actor_id, accion, recurso, hash_version, hash
            )
            VALUES (
              ${tenantId}, NULL, 'sin-actor', 'test', 2, ${"0".repeat(64)}
            )
          `;
        }),
      ).rejects.toThrow(/null|constraint|restricción/i);

      await tx`
        INSERT INTO bitacora_auditoria (
          tenant_id, actor_id, accion, recurso, hash_version, prev_hash, hash
        )
        VALUES (
          ${tenantId}, 'actor-test', 'genesis', 'test', 2, NULL, ${genesis}
        )
      `;

      await expect(
        tx.savepoint(async (sp) => {
          await sp`
            INSERT INTO bitacora_auditoria (
              tenant_id, actor_id, accion, recurso, hash_version, prev_hash, hash
            )
            VALUES (
              ${tenantId}, 'actor-test', 'otra-genesis', 'test', 2, NULL,
              ${"3".repeat(64)}
            )
          `;
        }),
      ).rejects.toThrow(/head|cabeza|cadena|unique|únic/i);

      await tx`
        INSERT INTO bitacora_auditoria (
          tenant_id, actor_id, accion, recurso, hash_version, prev_hash, hash
        )
        VALUES (
          ${tenantId}, 'actor-test', 'sucesor', 'test', 2, ${genesis}, ${sucesor}
        )
      `;

      await expect(
        tx.savepoint(async (sp) => {
          await sp`
            INSERT INTO bitacora_auditoria (
              tenant_id, actor_id, accion, recurso, hash_version, prev_hash, hash
            )
            VALUES (
              ${tenantId}, 'actor-test', 'hash-duplicado', 'test', 2,
              ${sucesor}, ${genesis}
            )
          `;
        }),
      ).rejects.toThrow(/duplicate|duplicada|unique|únic/i);

      await expect(
        tx.savepoint(async (sp) => {
          await sp`
            INSERT INTO bitacora_auditoria (
              tenant_id, actor_id, accion, recurso, hash_version, prev_hash, hash
            )
            VALUES (
              ${tenantId}, 'actor-test', 'fork', 'test', 2, ${genesis},
              ${"4".repeat(64)}
            )
          `;
        }),
      ).rejects.toThrow(/head|cabeza|cadena|unique|únic/i);

      const head = await tx`
        SELECT head_hash
        FROM auditoria_cadena_cabeza
        WHERE tenant_id = ${tenantId}
      `;
      expect(head).toEqual([{ head_hash: sucesor }]);
    });
  });

  it("rechaza un ciclo desconectado en un INSERT multi-row", async () => {
    const tenantId = `test-audit-ciclo-${randomUUID()}`;
    const hashA = "a".repeat(64);
    const hashB = "b".repeat(64);

    await conRollback(tenantId, async (tx) => {
      await expect(
        tx`
          INSERT INTO bitacora_auditoria (
            tenant_id, actor_id, accion, recurso, hash_version, prev_hash, hash
          )
          VALUES
            (${tenantId}, 'actor-test', 'a', 'test', 2, ${hashB}, ${hashA}),
            (${tenantId}, 'actor-test', 'b', 'test', 2, ${hashA}, ${hashB})
        `,
      ).rejects.toThrow(/head|cabeza|cadena/i);
    });
  });
});
