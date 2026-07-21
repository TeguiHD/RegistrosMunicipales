import type { ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { describe, expect, it, vi } from "vitest";
import { PUBLICO_KEY } from "../../shared/http/publico.decorator.js";
import { PERMISO_KEY } from "./requiere-permiso.decorator.js";
import { ProteccionGlobalGuard } from "./proteccion-global.guard.js";

function contexto(
  publicoEn: "handler" | "clase" | null = null,
  permisoEn: "handler" | "clase" | null = null,
): ExecutionContext {
  const handler = () => undefined;
  const clase = class {};
  if (publicoEn === "handler") {
    Reflect.defineMetadata(PUBLICO_KEY, true, handler);
  }
  if (publicoEn === "clase") {
    Reflect.defineMetadata(PUBLICO_KEY, true, clase);
  }
  if (permisoEn) {
    Reflect.defineMetadata(
      PERMISO_KEY,
      { recurso: "custodia", accion: "leer" },
      permisoEn === "handler" ? handler : clase,
    );
  }
  return {
    getHandler: () => handler,
    getClass: () => clase,
  } as unknown as ExecutionContext;
}

describe("ProteccionGlobalGuard", () => {
  it.each(["handler", "clase"] as const)(
    "omite sesión y permiso sólo con @Publico en %s",
    async (publicoEn) => {
      const sesionGuard = { canActivate: vi.fn() };
      const permisoGuard = { canActivate: vi.fn() };
      const guard = new ProteccionGlobalGuard(
        new Reflector(),
        sesionGuard as never,
        permisoGuard as never,
      );

      await expect(guard.canActivate(contexto(publicoEn))).resolves.toBe(true);
      expect(sesionGuard.canActivate).not.toHaveBeenCalled();
      expect(permisoGuard.canActivate).not.toHaveBeenCalled();
    },
  );

  it("exige sesión y luego permiso para cualquier otra ruta", async () => {
    const orden: string[] = [];
    const sesionGuard = {
      canActivate: vi.fn(async () => {
        orden.push("sesion");
        return true;
      }),
    };
    const permisoGuard = {
      canActivate: vi.fn(() => {
        orden.push("permiso");
        return true;
      }),
    };
    const guard = new ProteccionGlobalGuard(
      new Reflector(),
      sesionGuard as never,
      permisoGuard as never,
    );

    await expect(guard.canActivate(contexto())).resolves.toBe(true);
    expect(orden).toEqual(["sesion", "permiso"]);
  });

  it.each(["handler", "clase"] as const)(
    "un permiso de %s prevalece sobre @Publico",
    async (permisoEn) => {
      const sesionGuard = { canActivate: vi.fn(async () => true) };
      const permisoGuard = { canActivate: vi.fn(() => true) };
      const guard = new ProteccionGlobalGuard(
        new Reflector(),
        sesionGuard as never,
        permisoGuard as never,
      );

      await expect(
        guard.canActivate(contexto("clase", permisoEn)),
      ).resolves.toBe(true);
      expect(sesionGuard.canActivate).toHaveBeenCalledOnce();
      expect(permisoGuard.canActivate).toHaveBeenCalledOnce();
    },
  );

  it("deniega y no consulta permisos si el guard de sesión retorna false", async () => {
    const sesionGuard = { canActivate: vi.fn(async () => false) };
    const permisoGuard = { canActivate: vi.fn(() => true) };
    const guard = new ProteccionGlobalGuard(
      new Reflector(),
      sesionGuard as never,
      permisoGuard as never,
    );

    await expect(guard.canActivate(contexto())).resolves.toBe(false);
    expect(sesionGuard.canActivate).toHaveBeenCalledOnce();
    expect(permisoGuard.canActivate).not.toHaveBeenCalled();
  });
});
