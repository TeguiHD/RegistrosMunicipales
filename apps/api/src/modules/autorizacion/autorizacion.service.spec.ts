import { describe, it, expect } from "vitest";
import { AutorizacionService } from "./autorizacion.service.js";

const svc = new AutorizacionService();

describe("AutorizacionService (RBAC deny-by-default)", () => {
  it("digitador puede crear alerta", () => {
    expect(svc.puede("digitador", { alerta: ["crear"] })).toBe(true);
  });
  it("consulta NO puede crear alerta", () => {
    expect(svc.puede("consulta", { alerta: ["crear"] })).toBe(false);
  });
  it("rol desconocido es denegado por defecto", () => {
    expect(svc.puede("fantasma", { alerta: ["leer"] })).toBe(false);
  });
  it("una membresía multirrol usa la unión de permisos de Better Auth", () => {
    expect(svc.puede("consulta,digitador", { custodia: ["crear"] })).toBe(true);
    expect(svc.puede("consulta, digitador", { custodia: ["crear"] })).toBe(
      true,
    );
    expect(svc.puede("fantasma,consulta", { custodia: ["crear"] })).toBe(false);
  });
  it.each(["fantasma,digitador", "digitador,fantasma", "digitador,,consulta"])(
    "una membresía multirrol inválida falla cerrada: %s",
    (rol) => {
      expect(svc.puede(rol, { custodia: ["crear"] })).toBe(false);
    },
  );
  it("claves de la cadena de prototipos son denegadas, no lanzan", () => {
    expect(svc.puede("constructor" as never, { alerta: ["leer"] })).toBe(false);
    expect(svc.puede("__proto__" as never, { alerta: ["leer"] })).toBe(false);
    expect(svc.puede("hasOwnProperty" as never, { alerta: ["leer"] })).toBe(
      false,
    );
  });
});

describe("AutorizacionService (ABAC alcance)", () => {
  it("jefe_departamento solo dentro de su departamento", () => {
    const ctx = { rol: "jefe_departamento" as const, departamentoId: "d1" };
    const permiso = { alerta: ["actualizar"] };
    expect(svc.dentroDeAlcance(ctx, permiso, { departamentoId: "d1" })).toBe(
      true,
    );
    expect(svc.dentroDeAlcance(ctx, permiso, { departamentoId: "d2" })).toBe(
      false,
    );
  });
  it("supervisor no está acotado por departamento", () => {
    const ctx = { rol: "supervisor" as const, departamentoId: "d1" };
    expect(
      svc.dentroDeAlcance(
        ctx,
        { alerta: ["actualizar"] },
        { departamentoId: "d2" },
      ),
    ).toBe(true);
  });
  it("multirrol con un rol desconocido falla cerrado también en ABAC", () => {
    const ctx = {
      rol: "jefe_departamento,fantasma",
      departamentoId: "d1",
    };
    const permiso = { alerta: ["actualizar"] };
    expect(svc.dentroDeAlcance(ctx, permiso, { departamentoId: "d1" })).toBe(
      false,
    );
    expect(svc.dentroDeAlcance(ctx, permiso, { departamentoId: "d2" })).toBe(
      false,
    );
  });
  it("un rol conocido de lectura no presta alcance al permiso de jefatura", () => {
    const ctx = {
      rol: "jefe_departamento,consulta",
      departamentoId: "d1",
    };
    expect(
      svc.dentroDeAlcance(
        ctx,
        { alerta: ["actualizar"] },
        { departamentoId: "d2" },
      ),
    ).toBe(false);
  });
  it("rol desconocido falla cerrado también en ABAC", () => {
    expect(
      svc.dentroDeAlcance(
        { rol: "fantasma", departamentoId: "d1" },
        { alerta: ["leer"] },
        { departamentoId: "d1" },
      ),
    ).toBe(false);
  });
});
