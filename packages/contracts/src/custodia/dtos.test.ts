import { describe, it, expect } from "vitest";
import { crearCustodiaSchema, actualizarCustodiaSchema } from "./dtos.js";

const base = {
  nIngreso: 12571,
  fechaIngreso: "2026-07-18T14:00:00.000Z",
  patente: "bf-dr-12",
  conLlave: true,
  trasladoPor: "municipio",
};

describe("crearCustodiaSchema", () => {
  it("acepta un ingreso mínimo válido y normaliza la patente", () => {
    const r = crearCustodiaSchema.parse(base);
    expect(r.patente).toBe("BFDR12");
    expect(r.estadoActual).toBe("ingresado"); // default
  });
  it("acepta patente ausente (SIN PPU)", () => {
    const sinPatente = {
      nIngreso: 12571,
      fechaIngreso: "2026-07-18T14:00:00.000Z",
      conLlave: true,
      trasladoPor: "municipio",
    };
    expect(crearCustodiaSchema.safeParse(sinPatente).success).toBe(true);
  });
  it("rechaza patente inválida", () => {
    expect(crearCustodiaSchema.safeParse({ ...base, patente: "12ABCD" }).success).toBe(false);
  });
  it("rechaza trasladoPor fuera del enum", () => {
    expect(crearCustodiaSchema.safeParse({ ...base, trasladoPor: "helicoptero" }).success).toBe(false);
  });
  it("rechaza nIngreso no entero", () => {
    expect(crearCustodiaSchema.safeParse({ ...base, nIngreso: 1.5 }).success).toBe(false);
  });
});

describe("actualizarCustodiaSchema", () => {
  it("no inyecta estadoActual en una actualización parcial que no lo menciona", () => {
    const r = actualizarCustodiaSchema.parse({ observaciones: "hola", version: 3 });
    expect("estadoActual" in r).toBe(false);
  });
});
