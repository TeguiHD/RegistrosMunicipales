import { describe, it, expect } from "vitest";
import { randomBytes } from "node:crypto";
import { blindIndex } from "./blind-index.js";

describe("blindIndex", () => {
  it("es determinista para la misma clave y valor", () => {
    const key = randomBytes(32);
    expect(blindIndex("12.345.678-9", key)).toBe(blindIndex("12.345.678-9", key));
  });
  it("cambia con la clave", () => {
    expect(blindIndex("x", randomBytes(32))).not.toBe(blindIndex("x", randomBytes(32)));
  });
});

describe("blindIndex — separación de dominio (context)", () => {
  it("el mismo valor y clave con contextos distintos produce digests distintos", () => {
    const key = randomBytes(32);
    const rut = blindIndex("12.345.678-9", key, "persona.rut");
    const telefono = blindIndex("12.345.678-9", key, "persona.telefono");
    expect(rut).not.toBe(telefono);
  });

  it("es determinista para el mismo valor, clave y contexto", () => {
    const key = randomBytes(32);
    expect(blindIndex("12.345.678-9", key, "persona.rut")).toBe(
      blindIndex("12.345.678-9", key, "persona.rut"),
    );
  });
});
