import { describe, expect, it } from "vitest";
import {
  calcularHashNormalizado,
  normalizarEntradaAuditoriaV1Legacy,
} from "./auditoria-hash.js";
import {
  afirmarMismoDestinoDatabase,
  afirmarRolMantenimiento,
  afirmarVerificacionNoVacia,
  type FilaAuditoriaV1,
  verificarCadenaV1,
} from "./auditoria-v1-verifier.js";

const HASH_EXTERNO = "e".repeat(64);

function crearFila(
  id: string,
  prevHash: string | null,
  overrides: Partial<FilaAuditoriaV1> = {},
): FilaAuditoriaV1 {
  const base = {
    id,
    tenantId: "tenant-a",
    actorId: "actor-1",
    accion: "crear",
    recurso: `custodia:${id}`,
    datos: { id },
    prevHash,
  };
  const entrada = { ...base, ...overrides };
  const hash = calcularHashNormalizado(
    entrada.prevHash,
    normalizarEntradaAuditoriaV1Legacy({
      tenantId: entrada.tenantId,
      actorId: entrada.actorId ?? undefined,
      accion: entrada.accion,
      recurso: entrada.recurso,
      datos: entrada.datos,
    }),
  );

  return { ...entrada, hash, ...overrides };
}

describe("verificarCadenaV1", () => {
  it("verifica una cadena válida y resume eventos y tenants", () => {
    const primero = crearFila("evento-1", null);
    const segundo = crearFila("evento-2", primero.hash);
    const otroTenant = crearFila("evento-3", null, {
      tenantId: "tenant-b",
      actorId: "actor-2",
    });

    expect(verificarCadenaV1([segundo, otroTenant, primero])).toEqual({
      eventos: 3,
      tenants: 2,
    });
  });

  it("rechaza un hash alterado", () => {
    const fila = crearFila("evento-1", null);

    expect(() =>
      verificarCadenaV1([{ ...fila, hash: "a".repeat(64) }]),
    ).toThrow(/hash v1 inválido.*evento-1/i);
  });

  it.each([
    ["tenant_id", { tenantId: " tenant-a " }],
    ["actor_id", { actorId: " actor-1 " }],
    ["accion", { accion: " crear " }],
    ["recurso", { recurso: " custodia:evento-1 " }],
  ] as const)(
    "rechaza %s con whitespace aunque su hash use el valor normalizado",
    (campo, overrides) => {
      const fila = crearFila("evento-1", null, overrides);

      expect(() => verificarCadenaV1([fila])).toThrow(
        new RegExp(`${campo}.*forma canónica`, "i"),
      );
    },
  );

  it("acepta un actor_id histórico nulo válido en v1", () => {
    const fila = crearFila("evento-1", null, { actorId: null });

    expect(verificarCadenaV1([fila])).toEqual({
      eventos: 1,
      tenants: 1,
    });
  });

  it("rechaza bifurcaciones", () => {
    const genesis = crearFila("evento-1", null);
    const ramaA = crearFila("evento-2", genesis.hash);
    const ramaB = crearFila("evento-3", genesis.hash);

    expect(() => verificarCadenaV1([genesis, ramaA, ramaB])).toThrow(
      /bifurcación.*prev_hash/i,
    );
  });

  it("rechaza una cadena desconectada", () => {
    const genesis = crearFila("evento-1", null);
    const huerfano = crearFila("evento-2", HASH_EXTERNO);

    expect(() => verificarCadenaV1([genesis, huerfano])).toThrow(
      /desconectada o cíclica/i,
    );
  });

  it("rechaza un ciclo sin génesis", () => {
    const hashA = "a".repeat(64);
    const hashB = "b".repeat(64);
    const filaA = {
      ...crearFila("evento-1", hashB),
      hash: hashA,
    };
    const filaB = {
      ...crearFila("evento-2", hashA),
      hash: hashB,
    };

    expect(() => verificarCadenaV1([filaA, filaB])).toThrow(
      /desconectada o cíclica.*génesis/i,
    );
  });

  it("acepta payloads históricos v1 mayores a 64 KiB", () => {
    const fila = crearFila("evento-1", null, {
      datos: { contenido: "x".repeat(70 * 1024) },
    });

    expect(verificarCadenaV1([fila])).toEqual({
      eventos: 1,
      tenants: 1,
    });
  });
});

describe("afirmarRolMantenimiento", () => {
  it("rechaza roles sin rolsuper ni rolbypassrls", () => {
    expect(() =>
      afirmarRolMantenimiento({
        rolsuper: false,
        rolbypassrls: false,
      }),
    ).toThrow(/rol de mantenimiento.*rolsuper.*rolbypassrls/i);
  });

  it.each([
    { rolsuper: true, rolbypassrls: false },
    { rolsuper: false, rolbypassrls: true },
  ])("acepta una identidad privilegiada: %o", (identidad) => {
    expect(() => afirmarRolMantenimiento(identidad)).not.toThrow();
  });
});

describe("precondiciones operativas del verificador", () => {
  it("exige que la credencial de mantenimiento y el owner apunten al mismo destino", () => {
    expect(() =>
      afirmarMismoDestinoDatabase(
        "postgres://maintenance:a@db.internal:5432/alertas",
        "postgres://owner:b@db.internal:5432/otra",
      ),
    ).toThrow(/misma instancia\/base/i);

    expect(
      afirmarMismoDestinoDatabase(
        "postgres://maintenance:a@db.internal:5432/alertas",
        "postgresql://owner:b@db.internal/alertas",
      ),
    ).toEqual({
      database: "alertas",
      host: "db.internal",
      port: "5432",
    });
  });

  it("rechaza overrides de destino aunque ambos pathnames parezcan iguales", () => {
    expect(() =>
      afirmarMismoDestinoDatabase(
        "postgres://maintenance:a@db.internal/alertas?database=otra",
        "postgres://owner:b@db.internal/alertas",
      ),
    ).toThrow(/no puede sobrescribir/i);
    expect(() =>
      afirmarMismoDestinoDatabase(
        "postgres://maintenance:a@db.internal/alertas",
        "postgres://owner:b@db.internal/alertas%5Fprod",
      ),
    ).toThrow(/escapes|ambiguas/i);
  });

  it("requiere opt-in explícito si no hay historia v1", () => {
    expect(() => afirmarVerificacionNoVacia(0, false)).toThrow(
      /bitácora v1.*vacía/i,
    );
    expect(() => afirmarVerificacionNoVacia(0, true)).not.toThrow();
    expect(() => afirmarVerificacionNoVacia(1, false)).not.toThrow();
  });
});
