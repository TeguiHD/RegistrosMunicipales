import { afterEach, describe, expect, it } from "vitest";
import { envODevFallback } from "./env.js";

const entornoOriginal = { ...process.env };

afterEach(() => {
  process.env = { ...entornoOriginal };
});

describe("envODevFallback", () => {
  it("devuelve el valor de entorno cuando existe", () => {
    process.env["FOO_X"] = "real";

    expect(envODevFallback("FOO_X", "dev")).toBe("real");
  });

  it("devuelve el fallback fuera de producción cuando la variable falta", () => {
    delete process.env["FOO_X"];
    process.env["NODE_ENV"] = "test";

    expect(envODevFallback("FOO_X", "dev")).toBe("dev");
  });

  it("considera vacío como ausente", () => {
    process.env["FOO_X"] = "";
    process.env["NODE_ENV"] = "test";

    expect(envODevFallback("FOO_X", "dev")).toBe("dev");
  });

  it("lanza en producción cuando la variable falta", () => {
    delete process.env["FOO_X"];
    process.env["NODE_ENV"] = "production";

    expect(() => envODevFallback("FOO_X", "dev")).toThrow(/FOO_X/);
  });
});
