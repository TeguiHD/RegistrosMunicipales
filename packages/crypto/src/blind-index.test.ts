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
