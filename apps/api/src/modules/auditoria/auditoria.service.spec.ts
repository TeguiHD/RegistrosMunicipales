import { describe, it, expect } from "vitest";
import { AuditoriaService } from "./auditoria.service.js";

describe("AuditoriaService hash-chain", () => {
  it("encadena el hash con el anterior", () => {
    const svc = new AuditoriaService();
    const h1 = svc.calcularHash(null, { accion: "login", recurso: "sesion" });
    const h2 = svc.calcularHash(h1, { accion: "crear", recurso: "alerta" });
    expect(h1).toMatch(/^[a-f0-9]{64}$/);
    expect(h2).not.toBe(h1);
    // recomputar con el mismo prev da el mismo hash (determinista)
    expect(svc.calcularHash(h1, { accion: "crear", recurso: "alerta" })).toBe(h2);
  });

  it("liga la atribución (tenant/actor) al hash: distinta identidad, distinto hash; misma identidad, hash determinista", () => {
    const svc = new AuditoriaService();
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
});
