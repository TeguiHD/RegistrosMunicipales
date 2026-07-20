import { describe, it, expect } from "vitest";
import { normalizarPatente, esPatenteValida, patenteSchema } from "./patente.js";

describe("normalizarPatente", () => {
  it("quita separadores y pasa a mayúsculas", () => {
    expect(normalizarPatente("bf-dr 12")).toBe("BFDR12");
  });
});

describe("esPatenteValida", () => {
  it("acepta auto nuevo (4 letras + 2 dígitos)", () => {
    expect(esPatenteValida("BFDR12")).toBe(true);
  });
  it("acepta auto antiguo (2 letras + 4 dígitos)", () => {
    expect(esPatenteValida("AB1234")).toBe(true);
  });
  it("acepta moto (2 letras + 3 dígitos)", () => {
    expect(esPatenteValida("AB123")).toBe(true);
  });
  it("acepta moto nueva (3 letras + 2 dígitos)", () => {
    expect(esPatenteValida("ABC12")).toBe(true);
  });
  it("rechaza formato inválido", () => {
    expect(esPatenteValida("12ABCD")).toBe(false);
  });
  it("rechaza cadena vacía", () => {
    expect(esPatenteValida("")).toBe(false);
  });
});

describe("patenteSchema", () => {
  it("normaliza y acepta", () => {
    expect(patenteSchema.parse("bf-dr-12")).toBe("BFDR12");
  });
  it("rechaza inválida", () => {
    expect(patenteSchema.safeParse("XX").success).toBe(false);
  });
});
