import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test, type TestingModule } from "@nestjs/testing";
import { withTenant } from "@plataforma/db";
import type { Sql } from "postgres";
import { APP_SQL } from "../../shared/db/index.js";
import { AuditoriaModule } from "./auditoria.module.js";
import { AuditoriaService } from "./auditoria.service.js";

interface FilaAuditoria {
  tenantId: string;
  actorId: string;
  accion: string;
  recurso: string;
  datos: unknown;
  prevHash: string | null;
  hash: string;
}

const TOTAL_EVENTOS = 16;
const TENANT_ID = `test-auditoria-${randomUUID()}`;
const TENANT_DATOS_FALSY = `test-auditoria-falsy-${randomUUID()}`;

describe("AuditoriaService.registrar", () => {
  let moduleRef: TestingModule;
  let service: AuditoriaService;
  let sql: Sql;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AuditoriaModule],
    }).compile();
    service = moduleRef.get(AuditoriaService);
    sql = moduleRef.get<Sql>(APP_SQL);
  });

  afterAll(async () => {
    // La bitácora es append-only: el tenant aleatorio evita colisiones entre
    // ejecuciones y la base efímera de CI descarta las filas al terminar.
    await moduleRef?.close();
  });

  it("corre con READ COMMITTED, requisito del lock seguido por lectura del leaf", async () => {
    const aislamiento = await withTenant(sql, TENANT_ID, async (tx) =>
      tx`SHOW transaction_isolation`,
    );

    expect(aislamiento[0]?.["transaction_isolation"]).toBe("read committed");
  });

  it("persiste false, cero y string vacío como JSON, no como null", async () => {
    const casos = [
      { accion: "dato-false", datos: false },
      { accion: "dato-cero", datos: 0 },
      { accion: "dato-vacio", datos: "" },
    ] as const;

    for (const caso of casos) {
      await service.registrar({
        tenantId: TENANT_DATOS_FALSY,
        actorId: "actor-prueba",
        accion: caso.accion,
        recurso: "custodia:datos",
        datos: caso.datos,
      });
    }

    const filas = await withTenant(sql, TENANT_DATOS_FALSY, async (tx) =>
      tx`
        SELECT accion, datos
        FROM bitacora_auditoria
        WHERE tenant_id = ${TENANT_DATOS_FALSY}
      `,
    );
    const datosPorAccion = Object.fromEntries(
      filas.map((fila) => [fila["accion"], fila["datos"]]),
    );

    expect(datosPorAccion).toEqual({
      "dato-false": false,
      "dato-cero": 0,
      "dato-vacio": "",
    });
  });

  it("serializa escritores concurrentes en una única cadena verificable", async () => {
    const resultados = await Promise.all(
      Array.from({ length: TOTAL_EVENTOS }, (_, indice) =>
        service.registrar({
          tenantId: ` ${TENANT_ID} `,
          actorId: " actor-prueba ",
          accion: ` evento-${indice} `,
          recurso: ` custodia:${indice} `,
          datos: {
            zeta: false,
            indice,
            anidado: { vacio: "", cero: 0 },
          },
        }),
      ),
    );

    const filas = await withTenant(sql, TENANT_ID, async (tx) =>
      tx`
        SELECT
          tenant_id AS "tenantId",
          actor_id AS "actorId",
          accion,
          recurso,
          datos,
          prev_hash AS "prevHash",
          hash
        FROM bitacora_auditoria
        WHERE tenant_id = ${TENANT_ID}
      `,
    ) as unknown as FilaAuditoria[];

    expect(filas).toHaveLength(TOTAL_EVENTOS);
    expect(new Set(resultados.map(({ hash }) => hash))).toEqual(
      new Set(filas.map(({ hash }) => hash)),
    );

    const genesis = filas.filter(({ prevHash }) => prevHash === null);
    expect(genesis).toHaveLength(1);

    const hashes = new Set(filas.map(({ hash }) => hash));
    expect(hashes.size).toBe(TOTAL_EVENTOS);

    const usosPorPrev = new Map<string, number>();
    for (const { prevHash } of filas) {
      if (prevHash === null) continue;
      usosPorPrev.set(prevHash, (usosPorPrev.get(prevHash) ?? 0) + 1);
    }
    expect([...usosPorPrev.values()].every((usos) => usos === 1)).toBe(true);

    const hojas = filas.filter(({ hash }) => !usosPorPrev.has(hash));
    expect(hojas).toHaveLength(1);

    const filaPorPrev = new Map<string | null, FilaAuditoria>();
    for (const fila of filas) {
      expect(filaPorPrev.has(fila.prevHash)).toBe(false);
      filaPorPrev.set(fila.prevHash, fila);
    }

    const visitados = new Set<string>();
    let prevHash: string | null = null;
    while (true) {
      const fila = filaPorPrev.get(prevHash);
      if (!fila) break;

      expect(fila.tenantId).toBe(TENANT_ID);
      expect(fila.actorId).toBe("actor-prueba");
      expect(fila.datos).toMatchObject({
        zeta: false,
        anidado: { vacio: "", cero: 0 },
      });
      expect(
        service.calcularHash(prevHash, {
          tenantId: fila.tenantId,
          actorId: fila.actorId,
          accion: fila.accion,
          recurso: fila.recurso,
          datos: fila.datos,
        }),
      ).toBe(fila.hash);

      expect(visitados.has(fila.hash)).toBe(false);
      visitados.add(fila.hash);
      prevHash = fila.hash;
    }

    expect(visitados.size).toBe(TOTAL_EVENTOS);
    expect(prevHash).toBe(hojas[0]?.hash);

    const filasDesdeOtroTenant = await withTenant(
      sql,
      `${TENANT_ID}-ajeno`,
      async (tx) =>
        tx`
          SELECT id
          FROM bitacora_auditoria
          WHERE tenant_id = ${TENANT_ID}
        `,
    );
    expect(filasDesdeOtroTenant).toHaveLength(0);
  });
});
