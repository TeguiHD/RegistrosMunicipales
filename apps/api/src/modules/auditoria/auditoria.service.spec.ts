import { describe, expect, it, vi } from "vitest";
import { AuditoriaService } from "./auditoria.service.js";

describe("AuditoriaService hash-chain", () => {
  const crearServicio = () =>
    new AuditoriaService({
      registrar: vi.fn().mockResolvedValue({ hash: "a".repeat(64) }),
    } as never);

  it("encadena el hash con el anterior", () => {
    const svc = crearServicio();
    const h1 = svc.calcularHash(null, {
      tenantId: "tenant-a",
      actorId: "actor-1",
      accion: "login",
      recurso: "sesion",
    });
    const h2 = svc.calcularHash(h1, {
      tenantId: "tenant-a",
      actorId: "actor-1",
      accion: "crear",
      recurso: "alerta",
    });

    expect(h1).toMatch(/^[a-f0-9]{64}$/);
    expect(h2).not.toBe(h1);
    expect(
      svc.calcularHash(h1, {
        tenantId: "tenant-a",
        actorId: "actor-1",
        accion: "crear",
        recurso: "alerta",
      }),
    ).toBe(h2);
  });

  it("liga la atribución (tenant/actor) al hash: distinta identidad, distinto hash; misma identidad, hash determinista", () => {
    const svc = crearServicio();
    const base = { accion: "crear", recurso: "alerta" };

    const hTenantA = svc.calcularHash(null, { ...base, tenantId: "tenant-a", actorId: "actor-1" });
    const hTenantB = svc.calcularHash(null, { ...base, tenantId: "tenant-b", actorId: "actor-1" });
    const hActor2 = svc.calcularHash(null, { ...base, tenantId: "tenant-a", actorId: "actor-2" });

    // mismo accion/recurso, pero distinto tenantId o actorId => hash distinto
    expect(hTenantA).not.toBe(hTenantB);
    expect(hTenantA).not.toBe(hActor2);

    // misma entrada con campos de identidad es determinista
    expect(svc.calcularHash(null, { ...base, tenantId: "tenant-a", actorId: "actor-1" })).toBe(hTenantA);
  });

  it("versiona el payload canónico v1 con un vector conocido", () => {
    const svc = crearServicio();

    expect(
      svc.calcularHash(null, {
        tenantId: "t1",
        actorId: "u1",
        accion: "crear",
        recurso: "custodia:1",
      }),
    ).toBe("8c2f746e925c1820c54f4e34f393fcd35109504a2d976d4a30eb173d66b99207");
  });

  it("canonicaliza recursivamente las claves de datos JSON", () => {
    const svc = crearServicio();
    const base = {
      tenantId: "tenant-a",
      actorId: "actor-1",
      accion: "leer",
      recurso: "custodia:1",
    };

    const hashA = svc.calcularHash(null, {
      ...base,
      datos: {
        zeta: 3,
        anidado: { z: false, a: "", m: [0, { b: 2, a: 1 }] },
      },
    });
    const hashB = svc.calcularHash(null, {
      ...base,
      datos: {
        anidado: { a: "", m: [0, { a: 1, b: 2 }], z: false },
        zeta: 3,
      },
    });

    expect(hashA).toBe(hashB);
  });

  it.each([
    ["false", false],
    ["cero", 0],
    ["string vacío", ""],
  ])("preserva %s y no lo confunde con null", (_nombre, datos) => {
    const svc = crearServicio();
    const entrada = {
      tenantId: "tenant-a",
      actorId: "actor-1",
      accion: "crear",
      recurso: "custodia:1",
    };

    expect(svc.calcularHash(null, { ...entrada, datos })).not.toBe(
      svc.calcularHash(null, { ...entrada, datos: null }),
    );
  });

  it("rechaza datos que no son JSON válidos", () => {
    const svc = crearServicio();
    const entrada = {
      tenantId: "tenant-a",
      actorId: "actor-1",
      accion: "crear",
      recurso: "custodia:1",
    };
    const ciclico: Record<string, unknown> = {};
    ciclico["mismo"] = ciclico;

    expect(() =>
      svc.calcularHash(null, {
        ...entrada,
        datos: { valor: undefined },
      }),
    ).toThrow(/JSON/i);
    expect(() =>
      svc.calcularHash(null, {
        ...entrada,
        datos: Number.NaN,
      }),
    ).toThrow(/JSON/i);
    expect(() =>
      svc.calcularHash(null, {
        ...entrada,
        datos: 1n,
      }),
    ).toThrow(/JSON/i);
    expect(() =>
      svc.calcularHash(null, {
        ...entrada,
        datos: ciclico,
      }),
    ).toThrow(/JSON/i);
  });

  it("registrar exige identidad y textos no vacíos antes de tocar persistencia", async () => {
    const registrar = vi.fn().mockResolvedValue({ hash: "a".repeat(64) });
    const svc = new AuditoriaService({ registrar } as never);
    const base = { accion: "crear", recurso: "custodia:1" };

    await expect(
      svc.registrar({ ...base, tenantId: " ", actorId: "actor-1" }),
    ).rejects.toThrow(/tenantId/);
    await expect(
      svc.registrar({ ...base, tenantId: "tenant-a", actorId: "" }),
    ).rejects.toThrow(/actorId/);
    await expect(
      svc.registrar({
        ...base,
        tenantId: "tenant-a",
        actorId: "actor-1",
        accion: " ",
      }),
    ).rejects.toThrow(/accion/);
    await expect(
      svc.registrar({
        ...base,
        tenantId: "tenant-a",
        actorId: "actor-1",
        recurso: "\t",
      }),
    ).rejects.toThrow(/recurso/);
    expect(registrar).not.toHaveBeenCalled();
  });

  it("normaliza una sola entrada y conserva datos falsy al delegar", async () => {
    const registrar = vi.fn().mockResolvedValue({ hash: "a".repeat(64) });
    const svc = new AuditoriaService({ registrar } as never);

    await svc.registrar({
      tenantId: " tenant-a ",
      actorId: " actor-1 ",
      accion: " crear ",
      recurso: " custodia:1 ",
      datos: { z: false, a: 0, m: "" },
    });

    expect(registrar).toHaveBeenCalledWith({
      tenantId: "tenant-a",
      actorId: "actor-1",
      accion: "crear",
      recurso: "custodia:1",
      datos: { a: 0, m: "", z: false },
    });
  });
});
