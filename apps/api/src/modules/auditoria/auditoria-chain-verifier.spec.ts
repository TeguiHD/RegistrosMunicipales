import { describe, expect, it } from "vitest";
import {
  calcularHashNormalizado,
  calcularHashPersistidoNormalizado,
  normalizarEntradaAuditoria,
  normalizarEntradaAuditoriaV1Legacy,
} from "./auditoria-hash.js";
import {
  type CabezaAuditoriaPersistida,
  type FilaAuditoriaPersistida,
  verificarCadenaAuditoria,
} from "./auditoria-chain-verifier.js";

const ID_V1 = "11111111-1111-4111-8111-111111111111";
const ID_V2 = "22222222-2222-4222-8222-222222222222";
const FECHA_V1 = "2026-07-20T00:00:00.000Z";
const FECHA_V2 = "2026-07-20T00:00:01.123Z";

function filaV1(actorId: string | null = "actor-v1") {
  const entrada = {
    tenantId: "tenant-a",
    actorId: actorId ?? undefined,
    accion: "historico",
    recurso: "custodia:1",
    datos: { orden: 1 },
  };
  const hash = calcularHashNormalizado(
    null,
    normalizarEntradaAuditoriaV1Legacy(entrada),
  );
  return {
    id: ID_V1,
    tenantId: entrada.tenantId,
    actorId,
    accion: entrada.accion,
    recurso: entrada.recurso,
    datos: entrada.datos,
    prevHash: null,
    hash,
    hashVersion: 1,
    createdAt: FECHA_V1,
    createdAtIsCanonical: true,
  } satisfies FilaAuditoriaPersistida;
}

function filaV2(prevHash: string) {
  const entrada = {
    tenantId: "tenant-a",
    actorId: "actor-v2",
    accion: "actualizar",
    recurso: "custodia:1",
    datos: { orden: 2 },
  };
  const hash = calcularHashPersistidoNormalizado(
    prevHash,
    normalizarEntradaAuditoria(entrada),
    {
      id: ID_V2,
      createdAt: FECHA_V2,
      hashVersion: 2,
    },
  );
  return {
    id: ID_V2,
    ...entrada,
    prevHash,
    hash,
    hashVersion: 2,
    createdAt: FECHA_V2,
    createdAtIsCanonical: true,
  } satisfies FilaAuditoriaPersistida;
}

function cabeza(hash: string): CabezaAuditoriaPersistida {
  return { tenantId: "tenant-a", headHash: hash };
}

describe("verificarCadenaAuditoria", () => {
  it("verifica una cadena mixta v1→v2 y su cabeza", () => {
    const v1 = filaV1();
    const v2 = filaV2(v1.hash);

    expect(verificarCadenaAuditoria([v2, v1], [cabeza(v2.hash)])).toEqual({
      eventos: 2,
      tenants: 1,
      version1: 1,
      version2: 1,
    });
  });

  it("conserva compatibilidad con actor histórico nulo en v1", () => {
    const v1 = filaV1(null);

    expect(verificarCadenaAuditoria([v1], [cabeza(v1.hash)])).toEqual({
      eventos: 1,
      tenants: 1,
      version1: 1,
      version2: 0,
    });
  });

  it("detecta un hash v2 dummy aceptable sólo estructuralmente", () => {
    const v1 = filaV1();
    const v2 = { ...filaV2(v1.hash), hash: "f".repeat(64) };

    expect(() => verificarCadenaAuditoria([v1, v2], [cabeza(v2.hash)])).toThrow(
      /hash v2 inválido/i,
    );
  });

  it("detecta alteraciones de id/timestamp y precisión no canónica", () => {
    const v1 = filaV1();
    const v2 = filaV2(v1.hash);

    expect(() =>
      verificarCadenaAuditoria(
        [v1, { ...v2, id: "33333333-3333-4333-8333-333333333333" }],
        [cabeza(v2.hash)],
      ),
    ).toThrow(/hash v2 inválido/i);
    expect(() =>
      verificarCadenaAuditoria(
        [v1, { ...v2, createdAtIsCanonical: false }],
        [cabeza(v2.hash)],
      ),
    ).toThrow(/precisión de milisegundos/i);
  });

  it("aplica los límites v2 también a filas insertadas fuera del repository", () => {
    const v1 = filaV1();
    const v2 = {
      ...filaV2(v1.hash),
      datos: { contenido: "x".repeat(70 * 1024) },
    };

    expect(() => verificarCadenaAuditoria([v1, v2], [cabeza(v2.hash)])).toThrow(
      /datos supera 65536 bytes/i,
    );
  });

  it("detecta una cabeza ausente, desviada o sin cadena", () => {
    const v1 = filaV1();

    expect(() => verificarCadenaAuditoria([v1], [])).toThrow(
      /cabeza persistida no coincide/i,
    );
    expect(() =>
      verificarCadenaAuditoria([v1], [cabeza("a".repeat(64))]),
    ).toThrow(/cabeza persistida no coincide/i);
    expect(() => verificarCadenaAuditoria([], [cabeza(v1.hash)])).toThrow(
      /cabeza sin cadena/i,
    );
  });
});
