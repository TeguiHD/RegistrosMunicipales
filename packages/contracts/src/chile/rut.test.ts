import { describe, it, expect } from "vitest";
import { esRutValido, canonicalizarRut, rutSchema } from "./rut.js";

describe("esRutValido", () => {
  it("acepta RUT válido con DV numérico", () => {
    expect(esRutValido("18.992.351-1")).toBe(true);
  });
  it("acepta RUT válido con DV K", () => {
    expect(esRutValido("15.632.485-K")).toBe(true);
  });
  it("acepta RUT sin puntos ni formato", () => {
    expect(esRutValido("189923511")).toBe(true);
  });
  it("rechaza DV incorrecto", () => {
    expect(esRutValido("18.992.351-3")).toBe(false);
  });
  it("rechaza basura", () => {
    expect(esRutValido("no-es-rut")).toBe(false);
  });
});

describe("canonicalizarRut", () => {
  it("normaliza variantes de formato a la misma forma canónica", () => {
    expect(canonicalizarRut("15.632.485-K")).toBe("15632485-K");
    expect(canonicalizarRut("15632485k")).toBe("15632485-K");
  });
  it("lanza ante un RUT irrecuperable", () => {
    expect(() => canonicalizarRut("xx")).toThrow();
  });
});

describe("rutSchema", () => {
  it("transforma un RUT válido a su forma canónica", () => {
    expect(rutSchema.parse("15.632.485-k")).toBe("15632485-K");
  });
  it("falla ante un RUT inválido", () => {
    expect(rutSchema.safeParse("18.992.351-3").success).toBe(false);
  });
});
