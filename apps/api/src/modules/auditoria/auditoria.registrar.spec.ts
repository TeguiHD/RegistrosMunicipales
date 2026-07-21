import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test, type TestingModule } from "@nestjs/testing";
import { withTenant } from "@plataforma/db";
import postgres, { type Sql } from "postgres";
import { APP_SQL, TenantUnitOfWork } from "../../shared/db/index.js";
import { AuditoriaModule } from "./auditoria.module.js";
import { AuditoriaService } from "./auditoria.service.js";

interface FilaAuditoria {
  id: string;
  tenantId: string;
  actorId: string;
  accion: string;
  recurso: string;
  datos: unknown;
  hashVersion: 1 | 2;
  prevHash: string | null;
  hash: string;
  createdAt: Date | string;
}

const TOTAL_EVENTOS = 16;
const TENANT_ID = `test-auditoria-${randomUUID()}`;
const TENANT_DATOS_FALSY = `test-auditoria-falsy-${randomUUID()}`;
const TENANT_ATOMICIDAD = `test-auditoria-atomicidad-${randomUUID()}`;
const TENANT_COMMIT = `test-auditoria-commit-${randomUUID()}`;
const TENANT_FALLO_AUDITORIA = `test-auditoria-fallo-${randomUUID()}`;
const TENANT_TRANSICION = `test-auditoria-transicion-${randomUUID()}`;
const ROLLBACK = new Error("rollback-atomicidad");
const ownerUrl = process.env["DATABASE_URL"]?.trim();
if (!ownerUrl) {
  throw new Error(
    "DATABASE_URL es obligatoria; este test no usa la base de desarrollo por fallback",
  );
}
const ownerSql = postgres(ownerUrl, { max: 1 });

describe("AuditoriaService.registrar", () => {
  let moduleRef: TestingModule;
  let service: AuditoriaService;
  let sql: Sql;
  let unitOfWork: TenantUnitOfWork;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AuditoriaModule],
    }).compile();
    service = moduleRef.get(AuditoriaService);
    sql = moduleRef.get<Sql>(APP_SQL);
    unitOfWork = moduleRef.get(TenantUnitOfWork);
  });

  afterAll(async () => {
    // La bitácora es append-only: el tenant aleatorio evita colisiones entre
    // ejecuciones y la base efímera de CI descarta las filas al terminar.
    await moduleRef?.close();
    await ownerSql.end();
  });

  it("corre con READ COMMITTED, requisito del lock seguido por lectura del leaf", async () => {
    const aislamiento = await withTenant(
      sql,
      TENANT_ID,
      async (tx) => tx`SHOW transaction_isolation`,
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

    const filas = await withTenant(
      sql,
      TENANT_DATOS_FALSY,
      async (tx) =>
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

    const filas = (await withTenant(
      sql,
      TENANT_ID,
      async (tx) =>
        tx`
        SELECT
          id,
          tenant_id AS "tenantId",
          actor_id AS "actorId",
          accion,
          recurso,
          datos,
          hash_version AS "hashVersion",
          prev_hash AS "prevHash",
          hash,
          created_at AS "createdAt"
        FROM bitacora_auditoria
        WHERE tenant_id = ${TENANT_ID}
      `,
    )) as unknown as FilaAuditoria[];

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
      expect(fila.hashVersion).toBe(2);
      expect(
        service.calcularHashPersistido(
          prevHash,
          {
            tenantId: fila.tenantId,
            actorId: fila.actorId,
            accion: fila.accion,
            recurso: fila.recurso,
            datos: fila.datos,
          },
          {
            id: fila.id,
            createdAt: new Date(fila.createdAt).toISOString(),
            hashVersion: fila.hashVersion,
          },
        ),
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
    const headDesdeOtroTenant = await withTenant(
      sql,
      `${TENANT_ID}-ajeno`,
      async (tx) =>
        tx`
          SELECT tenant_id
          FROM auditoria_cadena_cabeza
          WHERE tenant_id = ${TENANT_ID}
        `,
    );
    expect(headDesdeOtroTenant).toHaveLength(0);
  });

  it("encadena v2 sobre una cabeza histórica v1 ya migrada", async () => {
    const entradaV1 = {
      tenantId: TENANT_TRANSICION,
      actorId: "actor-v1",
      accion: "historico",
      recurso: "custodia:v1",
    };
    const hashV1 = service.calcularHash(null, entradaV1);

    // 9008 impide correctamente crear nuevos v1. Para representar una fila
    // histórica que ya atravesó esa migración, el owner suspende sólo el
    // par de triggers durante esta transacción y escribe la cabeza que 9008
    // habría reconstruido. El lock DDL impide que otro writer vea ese estado.
    await ownerSql.begin(async (tx) => {
      await tx`SELECT set_config('app.tenant_id', ${TENANT_TRANSICION}, true)`;
      await tx`
        ALTER TABLE bitacora_auditoria
        DISABLE TRIGGER trg_auditoria_validar_enlace
      `;
      await tx`
        ALTER TABLE bitacora_auditoria
        DISABLE TRIGGER trg_auditoria_avanzar_cabeza
      `;
      await tx`
        INSERT INTO bitacora_auditoria (
          tenant_id, actor_id, accion, recurso, hash_version, hash
        )
        VALUES (
          ${TENANT_TRANSICION},
          ${entradaV1.actorId},
          ${entradaV1.accion},
          ${entradaV1.recurso},
          1,
          ${hashV1}
        )
      `;
      await tx`
        INSERT INTO auditoria_cadena_cabeza (tenant_id, head_hash)
        VALUES (${TENANT_TRANSICION}, ${hashV1})
      `;
      await tx`
        ALTER TABLE bitacora_auditoria
        ENABLE TRIGGER trg_auditoria_validar_enlace
      `;
      await tx`
        ALTER TABLE bitacora_auditoria
        ENABLE TRIGGER trg_auditoria_avanzar_cabeza
      `;
    });

    try {
      await unitOfWork.run(TENANT_TRANSICION, async (transaction) => {
        const { hash: hashV2 } = await service.registrarEn(transaction, {
          actorId: "actor-v2",
          accion: "actual",
          recurso: "custodia:v2",
        });
        const filas = await transaction.sql`
          SELECT hash_version, prev_hash, hash
          FROM bitacora_auditoria
          WHERE tenant_id = ${TENANT_TRANSICION}
          ORDER BY hash_version
        `;

        expect(filas).toEqual([
          expect.objectContaining({
            hash_version: 1,
            prev_hash: null,
            hash: hashV1,
          }),
          expect.objectContaining({
            hash_version: 2,
            prev_hash: hashV1,
            hash: hashV2,
          }),
        ]);
        throw ROLLBACK;
      });
    } catch (error) {
      if (error !== ROLLBACK) throw error;
    }
  });

  it("participa en la transacción del negocio y revierte ambos cambios", async () => {
    try {
      await unitOfWork.run(TENANT_ATOMICIDAD, async (transaction) => {
        await transaction.sql`
          INSERT INTO departamento (tenant_id, nombre)
          VALUES (${TENANT_ATOMICIDAD}, 'Departamento rollback')
        `;
        await service.registrarEn(transaction, {
          actorId: "actor-prueba",
          accion: "crear",
          recurso: "departamento",
        });
        throw ROLLBACK;
      });
    } catch (error) {
      if (error !== ROLLBACK) throw error;
    }

    const resultado = await withTenant(sql, TENANT_ATOMICIDAD, async (tx) => {
      const departamentos = await tx`
          SELECT id FROM departamento
          WHERE tenant_id = ${TENANT_ATOMICIDAD}
        `;
      const auditorias = await tx`
          SELECT id FROM bitacora_auditoria
          WHERE tenant_id = ${TENANT_ATOMICIDAD}
        `;
      return { departamentos, auditorias };
    });

    expect(resultado.departamentos).toHaveLength(0);
    expect(resultado.auditorias).toHaveLength(0);
  });

  it("confirma juntas la mutación de negocio y su auditoría", async () => {
    await unitOfWork.run(TENANT_COMMIT, async (transaction) => {
      await transaction.sql`
        INSERT INTO departamento (tenant_id, nombre)
        VALUES (${TENANT_COMMIT}, 'Departamento commit')
      `;
      await service.registrarEn(transaction, {
        actorId: "actor-prueba",
        accion: "crear",
        recurso: "departamento:commit",
      });
    });

    const resultado = await withTenant(sql, TENANT_COMMIT, async (tx) => {
      const departamentos = await tx`
        SELECT id FROM departamento
        WHERE tenant_id = ${TENANT_COMMIT}
      `;
      const auditorias = await tx`
        SELECT id FROM bitacora_auditoria
        WHERE tenant_id = ${TENANT_COMMIT}
      `;
      return { departamentos, auditorias };
    });

    expect(resultado.departamentos).toHaveLength(1);
    expect(resultado.auditorias).toHaveLength(1);
  });

  it("un fallo real de auditoría revierte la mutación previa", async () => {
    await expect(
      unitOfWork.run(TENANT_FALLO_AUDITORIA, async (transaction) => {
        await transaction.sql`
          INSERT INTO departamento (tenant_id, nombre)
          VALUES (
            ${TENANT_FALLO_AUDITORIA},
            'Departamento debe revertirse'
          )
        `;
        await service.registrarEn(transaction, {
          actorId: "   ",
          accion: "crear",
          recurso: "departamento:fallo",
        });
      }),
    ).rejects.toThrow(/actorId no puede estar vacío/i);

    const resultado = await withTenant(
      sql,
      TENANT_FALLO_AUDITORIA,
      async (tx) => {
        const departamentos = await tx`
          SELECT id FROM departamento
          WHERE tenant_id = ${TENANT_FALLO_AUDITORIA}
        `;
        const auditorias = await tx`
          SELECT id FROM bitacora_auditoria
          WHERE tenant_id = ${TENANT_FALLO_AUDITORIA}
        `;
        return { departamentos, auditorias };
      },
    );

    expect(resultado.departamentos).toHaveLength(0);
    expect(resultado.auditorias).toHaveLength(0);
  });
});
