import { describe, expect, it } from "vitest";
import { resolveMigrationDatabaseUrl } from "./migration-database-url.js";

const secureProductionUrl =
  "postgres://owner:secret@db.example/alertas?sslmode=verify-full";

describe("URL owner de migraciones", () => {
  it("usa fallback local sólo en development/test explícito", () => {
    expect(resolveMigrationDatabaseUrl({ NODE_ENV: "development" })).toContain(
      "@localhost:5432/alertas",
    );
    expect(resolveMigrationDatabaseUrl({ NODE_ENV: "test" })).toContain(
      "@localhost:5432/alertas",
    );
  });

  it("exige DATABASE_URL y TLS verificable en production", () => {
    expect(() =>
      resolveMigrationDatabaseUrl({ NODE_ENV: "production" }),
    ).toThrow(/DATABASE_URL/);
    expect(() =>
      resolveMigrationDatabaseUrl({
        NODE_ENV: "production",
        DATABASE_URL: "postgres://owner:secret@db.example/alertas",
      }),
    ).toThrow(/sslmode=verify-full/i);
    expect(
      resolveMigrationDatabaseUrl({
        NODE_ENV: "production",
        DATABASE_URL: secureProductionUrl,
      }),
    ).toBe(secureProductionUrl);
  });

  it("rechaza entornos desconocidos aun con URL configurada", () => {
    expect(() =>
      resolveMigrationDatabaseUrl({
        NODE_ENV: "staging",
        DATABASE_URL: secureProductionUrl,
      }),
    ).toThrow(/NODE_ENV/);
  });

  it("hereda la defensa contra precedencias ambiguas", () => {
    expect(() =>
      resolveMigrationDatabaseUrl({
        NODE_ENV: "production",
        DATABASE_URL: `${secureProductionUrl}&sslmode=disable`,
      }),
    ).toThrow(/duplicado/i);
  });
});
