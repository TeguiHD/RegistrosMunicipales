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
});
