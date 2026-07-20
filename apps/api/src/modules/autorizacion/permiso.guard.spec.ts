import {
  ForbiddenException,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { describe, expect, it } from "vitest";
import { AutorizacionService } from "./autorizacion.service.js";
import { PermisoGuard } from "./permiso.guard.js";
import {
  PERMISO_KEY,
  RequierePermiso,
  type PermisoRequerido,
} from "./requiere-permiso.decorator.js";

class ControladorPrueba {
  @RequierePermiso("custodia", "crear")
  crear(): void {}
}

function contexto(
  sesion: { rol: string } | undefined,
  permiso?: PermisoRequerido,
): ExecutionContext {
  const handler = (): void => {};
  if (permiso) Reflect.defineMetadata(PERMISO_KEY, permiso, handler);

  return {
    switchToHttp: () => ({ getRequest: () => ({ sesion }) }),
    getHandler: () => handler,
    getClass: () => ControladorPrueba,
  } as unknown as ExecutionContext;
}

const reflector = new Reflector();
const guard = new PermisoGuard(reflector, new AutorizacionService());

describe("@RequierePermiso", () => {
  it("publica recurso y acción mediante metadata legible por Reflector", () => {
    expect(
      reflector.get<PermisoRequerido>(
        PERMISO_KEY,
        ControladorPrueba.prototype.crear,
      ),
    ).toEqual({ recurso: "custodia", accion: "crear" });
  });
});

describe("PermisoGuard (deny-by-default)", () => {
  it("permite cuando el rol tiene el permiso declarado", () => {
    expect(
      guard.canActivate(
        contexto(
          { rol: "digitador" },
          { recurso: "custodia", accion: "crear" },
        ),
      ),
    ).toBe(true);
  });

  it("lanza 403 cuando el rol no tiene el permiso", () => {
    expect(() =>
      guard.canActivate(
        contexto(
          { rol: "consulta" },
          { recurso: "custodia", accion: "crear" },
        ),
      ),
    ).toThrow(ForbiddenException);
  });

  it("lanza 403 si el endpoint no declara permiso", () => {
    expect(() =>
      guard.canActivate(contexto({ rol: "super_admin" })),
    ).toThrow(ForbiddenException);
  });

  it("lanza 403 si falta el contexto de sesión", () => {
    expect(() =>
      guard.canActivate(
        contexto(undefined, { recurso: "custodia", accion: "leer" }),
      ),
    ).toThrow(ForbiddenException);
  });

  it.each([
    ["rol desconocido", "fantasma", "custodia", "leer"],
    ["acción desconocida", "super_admin", "custodia", "inventada"],
    ["recurso desconocido", "super_admin", "inventado", "leer"],
  ])("lanza 403 ante %s", (_caso, rol, recurso, accion) => {
    expect(() =>
      guard.canActivate(contexto({ rol }, { recurso, accion })),
    ).toThrow(ForbiddenException);
  });
});
