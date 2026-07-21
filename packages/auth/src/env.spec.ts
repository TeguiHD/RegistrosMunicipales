import { afterEach, describe, expect, it } from "vitest";
import { assertSecureAuthUrl, envODevFallback } from "./env.js";

const entornoOriginal = { ...process.env };

afterEach(() => {
  process.env = { ...entornoOriginal };
});

describe("envODevFallback", () => {
  it("prioriza un valor configurado en cualquier entorno", () => {
    process.env["AUTH_TEST_VALUE"] = "configurado";
    process.env["NODE_ENV"] = "production";

    expect(envODevFallback("AUTH_TEST_VALUE", "dev")).toBe("configurado");
  });

  it.each(["development", "test"])(
    "admite fallback sólo en NODE_ENV=%s",
    (nodeEnv) => {
      delete process.env["AUTH_TEST_VALUE"];
      process.env["NODE_ENV"] = nodeEnv;

      expect(envODevFallback("AUTH_TEST_VALUE", "dev")).toBe("dev");
    },
  );

  it("exige la variable cuando NODE_ENV=production", () => {
    delete process.env["AUTH_TEST_VALUE"];
    process.env["NODE_ENV"] = "production";

    expect(() => envODevFallback("AUTH_TEST_VALUE", "dev")).toThrow(
      /AUTH_TEST_VALUE/,
    );
  });

  it("trata espacios como ausencia", () => {
    process.env["AUTH_TEST_VALUE"] = "   ";
    process.env["NODE_ENV"] = "production";

    expect(() => envODevFallback("AUTH_TEST_VALUE", "dev")).toThrow(
      /AUTH_TEST_VALUE/,
    );
  });

  it.each([undefined, "staging-mal-escrito"])(
    "rechaza NODE_ENV=%s incluso con todas las variables presentes",
    (nodeEnv) => {
      process.env["AUTH_TEST_VALUE"] = "configurado";
      if (nodeEnv === undefined) delete process.env["NODE_ENV"];
      else process.env["NODE_ENV"] = nodeEnv;

      expect(() => envODevFallback("AUTH_TEST_VALUE", "dev")).toThrow(
        /NODE_ENV/,
      );
    },
  );
});

describe("assertSecureAuthUrl", () => {
  it("exige https en production", () => {
    process.env["NODE_ENV"] = "production";

    expect(() =>
      assertSecureAuthUrl("BETTER_AUTH_URL", "http://auth.example.test"),
    ).toThrow(/https.*development\/test/i);
    expect(
      assertSecureAuthUrl("BETTER_AUTH_URL", "https://auth.example.test"),
    ).toBe("https://auth.example.test");
  });

  it.each([undefined, "staging-mal-escrito"])(
    "rechaza NODE_ENV=%s aunque la URL sea https",
    (nodeEnv) => {
      if (nodeEnv === undefined) delete process.env["NODE_ENV"];
      else process.env["NODE_ENV"] = nodeEnv;

      expect(() =>
        assertSecureAuthUrl("BETTER_AUTH_URL", "https://auth.example.test"),
      ).toThrow(/NODE_ENV/);
    },
  );

  it("admite http local sólo fuera de producción y rechaza URLs ambiguas", () => {
    process.env["NODE_ENV"] = "test";

    expect(
      assertSecureAuthUrl("BETTER_AUTH_URL", "http://localhost:3001"),
    ).toBe("http://localhost:3001");
    expect(() =>
      assertSecureAuthUrl("BETTER_AUTH_URL", " http://localhost:3001 "),
    ).toThrow(/canónica/i);
    expect(() =>
      assertSecureAuthUrl("BETTER_AUTH_URL", "postgres://db"),
    ).toThrow(/http o https/i);
  });

  it.each([
    "https://usuario:secreto@auth.example.test",
    "https://auth.example.test/api/auth",
    "https://auth.example.test?redirect=otro",
    "https://auth.example.test#fragmento",
  ])("rechaza un baseURL que no sea sólo el origen: %s", (value) => {
    process.env["NODE_ENV"] = "production";

    expect(() => assertSecureAuthUrl("BETTER_AUTH_URL", value)).toThrow(
      /sólo el origen/i,
    );
  });
});
