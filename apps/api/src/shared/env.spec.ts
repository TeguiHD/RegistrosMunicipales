import { afterEach, describe, expect, it } from "vitest";
import { assertApplicationDatabaseTargets, envODevFallback } from "./env.js";

const entornoOriginal = { ...process.env };

afterEach(() => {
  process.env = { ...entornoOriginal };
});

describe("envODevFallback", () => {
  it("devuelve el valor de entorno cuando existe", () => {
    process.env["FOO_X"] = "real";
    process.env["NODE_ENV"] = "production";

    expect(envODevFallback("FOO_X", "dev")).toBe("real");
  });

  it("devuelve el fallback en test explícito cuando la variable falta", () => {
    delete process.env["FOO_X"];
    process.env["NODE_ENV"] = "test";

    expect(envODevFallback("FOO_X", "dev")).toBe("dev");
  });

  it.each(["", "   "])("considera '%s' como ausente", (valor) => {
    process.env["FOO_X"] = valor;
    process.env["NODE_ENV"] = "test";

    expect(envODevFallback("FOO_X", "dev")).toBe("dev");
  });

  it("lanza en producción cuando la variable falta", () => {
    delete process.env["FOO_X"];
    process.env["NODE_ENV"] = "production";

    expect(() => envODevFallback("FOO_X", "dev")).toThrow(/FOO_X/);
  });

  it("lanza también si NODE_ENV falta o es desconocido", () => {
    process.env["FOO_X"] = "incluso-configurado";
    delete process.env["NODE_ENV"];
    expect(() => envODevFallback("FOO_X", "dev")).toThrow(/NODE_ENV/);

    process.env["NODE_ENV"] = "staging-mal-escrito";
    expect(() => envODevFallback("FOO_X", "dev")).toThrow(/NODE_ENV/);
  });
});

describe("destinos PostgreSQL de la aplicación", () => {
  const owner = "postgres://owner:secret@db.example:5432/alertas_test";
  const app = "postgres://app_role:secret@db.example:5432/alertas_test";

  it("acepta credenciales distintas para el mismo destino", () => {
    expect(
      assertApplicationDatabaseTargets({
        NODE_ENV: "test",
        DATABASE_URL: owner,
        APP_DATABASE_URL: app,
      }),
    ).toEqual({ ownerUrl: owner, appUrl: app });
  });

  it.each([
    "postgres://app_role:secret@otra.example:5432/alertas_test",
    "postgres://app_role:secret@db.example:5433/alertas_test",
    "postgres://app_role:secret@db.example:5432/otra_test",
  ])("rechaza identidad y dominio cruzados: %s", (appUrl) => {
    expect(() =>
      assertApplicationDatabaseTargets({
        NODE_ENV: "test",
        DATABASE_URL: owner,
        APP_DATABASE_URL: appUrl,
      }),
    ).toThrow(/mismo host, puerto y base/i);
  });

  it.each([
    [
      "mismo rol para identidad y dominio",
      owner,
      "postgres://owner:otra@db.example:5432/alertas_test",
    ],
    [
      "rol de dominio distinto de app_role",
      owner,
      "postgres://otro_app:secret@db.example:5432/alertas_test",
    ],
  ])("rechaza %s", (_caso, ownerUrl, appUrl) => {
    expect(() =>
      assertApplicationDatabaseTargets({
        NODE_ENV: "test",
        DATABASE_URL: ownerUrl,
        APP_DATABASE_URL: appUrl,
      }),
    ).toThrow(/app_role.*distinto|roles de conexión/i);
  });

  it("mantiene fallbacks locales coherentes sólo en desarrollo/test", () => {
    expect(
      assertApplicationDatabaseTargets({ NODE_ENV: "development" }),
    ).toEqual({
      ownerUrl: "postgres://alertas:alertas_dev@localhost:5432/alertas",
      appUrl: "postgres://app_role:app_dev@localhost:5432/alertas",
    });
  });
});
