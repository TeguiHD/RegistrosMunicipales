import { afterEach, describe, expect, it } from "vitest";
import {
  assertRuntimePostgresConnectionUrl,
  assertSafePostgresConnectionUrl,
} from "./client.js";

const entornoOriginal = { ...process.env };

afterEach(() => {
  process.env = { ...entornoOriginal };
});

describe("seguridad de URLs PostgreSQL", () => {
  it.each([
    "database=produccion",
    "USER=owner",
    "role=owner",
    "session_authorization=owner",
    "options=-csearch_path%3Devil",
    "Search_Path=evil",
  ])("rechaza override de StartupMessage: %s", (query) => {
    expect(() =>
      assertSafePostgresConnectionUrl(
        `postgres://app_role:secret@localhost/alertas_test?${query}`,
        "APP_DATABASE_URL",
      ),
    ).toThrow(/no puede sobrescribir/i);
  });

  it.each([
    "session_replication_role=replica",
    "row_security=off",
    "client_encoding=SQL_ASCII",
  ])("rechaza GUC arbitraria en el StartupMessage: %s", (query) => {
    expect(() =>
      assertSafePostgresConnectionUrl(
        `postgres://app_role:secret@localhost/alertas_test?${query}`,
        "APP_DATABASE_URL",
      ),
    ).toThrow(/no admite el parámetro/i);
  });

  it("rechaza un pathname codificado que el driver no decodifica", () => {
    expect(() =>
      assertSafePostgresConnectionUrl(
        "postgres://app_role:secret@localhost/alertas%5Ftest",
      ),
    ).toThrow(/escapes|ambiguas/i);
  });

  it("rechaza parámetros duplicados antes de que el driver elija el último", () => {
    expect(() =>
      assertSafePostgresConnectionUrl(
        "postgres://app_role:secret@localhost/alertas_test" +
          "?sslmode=verify-full&sslmode=disable",
      ),
    ).toThrow(/duplicado/i);
  });

  it("rechaza URLs multi-host porque el preflight sólo valida una conexión", () => {
    for (const host of ["db-a,db-b", "db-a%2Cdb-b"]) {
      expect(() =>
        assertSafePostgresConnectionUrl(
          `postgres://app_role:secret@${host}/alertas_test`,
        ),
      ).toThrow(/único host/i);
    }
  });

  it.each([
    ["host explícito", "postgres:///alertas_test"],
    ["usuario explícito", "postgres://localhost/alertas_test"],
    ["fragmentos", "postgres://app_role:secret@localhost/alertas_test#oculto"],
  ])("exige %s en una URL canónica", (_caso, value) => {
    expect(() => assertSafePostgresConnectionUrl(value)).toThrow(
      /host|usuario|fragmento/i,
    );
  });

  it("exige TLS verificable únicamente en production", () => {
    process.env.NODE_ENV = "production";
    expect(() =>
      assertRuntimePostgresConnectionUrl(
        "postgres://app_role:secret@db.example/alertas",
        "APP_DATABASE_URL",
      ),
    ).toThrow(/sslmode=verify-full/i);
    expect(
      assertRuntimePostgresConnectionUrl(
        "postgres://app_role:secret@db.example/alertas?sslmode=verify-full",
        "APP_DATABASE_URL",
      ).hostname,
    ).toBe("db.example");

    process.env.NODE_ENV = "test";
    expect(
      assertRuntimePostgresConnectionUrl(
        "postgres://app_role:secret@localhost/alertas_test",
      ).hostname,
    ).toBe("localhost");
  });

  it("rechaza un NODE_ENV desconocido aunque la URL tenga TLS", () => {
    process.env.NODE_ENV = "staging";

    expect(() =>
      assertRuntimePostgresConnectionUrl(
        "postgres://app_role:secret@db.example/alertas?sslmode=verify-full",
      ),
    ).toThrow(/NODE_ENV/);
  });
});
