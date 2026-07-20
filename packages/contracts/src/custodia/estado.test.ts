import { describe, it, expect } from "vitest";
import { ESTADOS_CUSTODIA, esTransicionValida } from "./estado.js";

describe("estados de custodia", () => {
  it("expone los 6 estados canónicos", () => {
    expect(ESTADOS_CUSTODIA).toHaveLength(6);
    expect(ESTADOS_CUSTODIA).toContain("apto_remate");
  });
});

describe("esTransicionValida", () => {
  it("permite ingresado → apto_remate", () => {
    expect(esTransicionValida("ingresado", "apto_remate")).toBe(true);
  });
  it("permite apto_remate → subasta", () => {
    expect(esTransicionValida("apto_remate", "subasta")).toBe(true);
  });
  it("rechaza salir de un estado terminal (entregado → ingresado)", () => {
    expect(esTransicionValida("entregado", "ingresado")).toBe(false);
  });
  it("rechaza un salto ilegal (ingresado → rematado)", () => {
    expect(esTransicionValida("ingresado", "rematado")).toBe(false);
  });
});
