import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { resolveE2eDatabaseUrls } from "./database-test-guard.js";

const owner = "postgres://owner:secret@localhost:5432/alertas_test";
const app = "postgres://app_role:secret@localhost:5432/alertas_test";
const sharedOwner = "postgres://owner:secret@localhost:5432/alertas";
const sharedApp = "postgres://app_role:secret@localhost:5432/alertas";
const rootGuardPath = fileURLToPath(
  new URL("../../../scripts/assert-test-database.mjs", import.meta.url),
);

function runRootGuard(overrides: NodeJS.ProcessEnv) {
  return spawnSync(process.execPath, [rootGuardPath], {
    encoding: "utf8",
    env: {
      ...process.env,
      NODE_ENV: "test",
      DATABASE_URL: owner,
      APP_DATABASE_URL: app,
      ALLOW_TEST_DATABASE_MUTATION: undefined,
      ...overrides,
    },
  });
}

describe("resolveE2eDatabaseUrls", () => {
  it("exige URLs E2E explícitas", () => {
    expect(() =>
      resolveE2eDatabaseUrls({
        NODE_ENV: "test",
        DATABASE_URL: owner,
        APP_DATABASE_URL: app,
      }),
    ).toThrow(/E2E_DATABASE_URL/);
  });

  it("rechaza si las URLs E2E no apuntan al mismo destino configurado", () => {
    expect(() =>
      resolveE2eDatabaseUrls({
        NODE_ENV: "test",
        DATABASE_URL: owner,
        APP_DATABASE_URL: app,
        E2E_DATABASE_URL: "postgres://owner:secret@localhost:5432/otro_test",
        E2E_APP_DATABASE_URL: app,
      }),
    ).toThrow(/mismo destino/i);
  });

  it("acepta una base dedicada cuyo nombre contiene test", () => {
    expect(
      resolveE2eDatabaseUrls({
        NODE_ENV: "test",
        DATABASE_URL: owner,
        APP_DATABASE_URL: app,
        E2E_DATABASE_URL: owner,
        E2E_APP_DATABASE_URL: app,
      }),
    ).toEqual({ ownerUrl: owner, appUrl: app });
  });

  it("exige opt-in explícito para una base local compartida", () => {
    const base = {
      NODE_ENV: "test",
      DATABASE_URL: sharedOwner,
      APP_DATABASE_URL: sharedApp,
      E2E_DATABASE_URL: sharedOwner,
      E2E_APP_DATABASE_URL: sharedApp,
    };

    expect(() => resolveE2eDatabaseUrls(base)).toThrow(/dedicada.*test/i);
    expect(
      resolveE2eDatabaseUrls({
        ...base,
        ALLOW_TEST_DATABASE_MUTATION: "true",
      }),
    ).toEqual({ ownerUrl: sharedOwner, appUrl: sharedApp });
  });

  it("CI tampoco puede omitir el nombre de test", () => {
    const compartidaOwner = "postgres://owner:secret@db.internal:5432/alertas";
    const compartidaApp = "postgres://app_role:secret@db.internal:5432/alertas";

    expect(() =>
      resolveE2eDatabaseUrls({
        NODE_ENV: "test",
        CI: "true",
        DATABASE_URL: compartidaOwner,
        APP_DATABASE_URL: compartidaApp,
        E2E_DATABASE_URL: compartidaOwner,
        E2E_APP_DATABASE_URL: compartidaApp,
      }),
    ).toThrow(/dedicada.*test/i);
  });

  it("el override de una base compartida sólo se admite en localhost", () => {
    const remotoOwner = "postgres://owner:secret@db.internal:5432/alertas";
    const remotoApp = "postgres://app_role:secret@db.internal:5432/alertas";

    expect(() =>
      resolveE2eDatabaseUrls({
        NODE_ENV: "test",
        DATABASE_URL: remotoOwner,
        APP_DATABASE_URL: remotoApp,
        E2E_DATABASE_URL: remotoOwner,
        E2E_APP_DATABASE_URL: remotoApp,
        ALLOW_TEST_DATABASE_MUTATION: "true",
      }),
    ).toThrow(/sólo.*localhost/i);
  });

  it("prueba la barrera real invocada por los scripts de test", () => {
    expect(runRootGuard({}).status).toBe(0);

    const inseguro = runRootGuard({
      DATABASE_URL: sharedOwner,
      APP_DATABASE_URL: sharedApp,
    });
    expect(inseguro.status).not.toBe(0);
    expect(inseguro.stderr).toMatch(/base dedicada/i);

    expect(
      runRootGuard({
        DATABASE_URL: sharedOwner,
        APP_DATABASE_URL: sharedApp,
        ALLOW_TEST_DATABASE_MUTATION: "true",
      }).status,
    ).toBe(0);
  });

  it("la barrera real rechaza destinos owner/app distintos", () => {
    const resultado = runRootGuard({
      APP_DATABASE_URL: "postgres://app_role:secret@localhost:5432/otro_test",
    });

    expect(resultado.status).not.toBe(0);
    expect(resultado.stderr).toMatch(/misma base de test/i);
  });

  it("ambas barreras exigen app_role separado de la conexión owner", () => {
    const mismaCredencial =
      "postgres://owner:secret@localhost:5432/alertas_test";
    expect(() =>
      resolveE2eDatabaseUrls({
        NODE_ENV: "test",
        DATABASE_URL: mismaCredencial,
        APP_DATABASE_URL: mismaCredencial,
        E2E_DATABASE_URL: mismaCredencial,
        E2E_APP_DATABASE_URL: mismaCredencial,
      }),
    ).toThrow(/app_role.*distinto|roles de conexión/i);

    const resultado = runRootGuard({
      APP_DATABASE_URL: mismaCredencial,
    });
    expect(resultado.status).not.toBe(0);
    expect(resultado.stderr).toMatch(/app_role.*distinto|roles de conexión/i);
  });

  it("la barrera real jamás permite tests con NODE_ENV=production", () => {
    const resultado = runRootGuard({ NODE_ENV: "production" });

    expect(resultado.status).not.toBe(0);
    expect(resultado.stderr).toMatch(/no pueden correr en producción/i);
  });

  it("ambas barreras exigen NODE_ENV=test explícito", () => {
    expect(() =>
      resolveE2eDatabaseUrls({
        DATABASE_URL: owner,
        APP_DATABASE_URL: app,
        E2E_DATABASE_URL: owner,
        E2E_APP_DATABASE_URL: app,
      }),
    ).toThrow(/NODE_ENV=test/i);

    const resultado = runRootGuard({ NODE_ENV: "development" });
    expect(resultado.status).not.toBe(0);
    expect(resultado.stderr).toMatch(/NODE_ENV=test/i);
  });

  it("rechaza nombres codificados que postgres.js interpretaría distinto", () => {
    const ownerAmbiguo = "postgres://owner:secret@localhost:5432/prod%5Ftest";
    const appAmbiguo = "postgres://app_role:secret@localhost:5432/prod%5Ftest";

    expect(() =>
      resolveE2eDatabaseUrls({
        NODE_ENV: "test",
        DATABASE_URL: ownerAmbiguo,
        APP_DATABASE_URL: appAmbiguo,
        E2E_DATABASE_URL: ownerAmbiguo,
        E2E_APP_DATABASE_URL: appAmbiguo,
      }),
    ).toThrow(/escapes|ambigua/i);

    const resultado = runRootGuard({
      DATABASE_URL: ownerAmbiguo,
      APP_DATABASE_URL: appAmbiguo,
    });
    expect(resultado.status).not.toBe(0);
    expect(resultado.stderr).toMatch(/escapes|ambigua/i);
  });

  it("rechaza query params que sobrescriben el destino o usuario real", () => {
    const ownerEnganoso = `${owner}?database=produccion&user=otro_owner`;
    const appEnganoso = `${app}?database=produccion&user=owner`;

    expect(() =>
      resolveE2eDatabaseUrls({
        NODE_ENV: "test",
        DATABASE_URL: ownerEnganoso,
        APP_DATABASE_URL: appEnganoso,
        E2E_DATABASE_URL: ownerEnganoso,
        E2E_APP_DATABASE_URL: appEnganoso,
      }),
    ).toThrow(/no puede sobrescribir/i);

    const resultado = runRootGuard({
      DATABASE_URL: ownerEnganoso,
      APP_DATABASE_URL: appEnganoso,
    });
    expect(resultado.status).not.toBe(0);
    expect(resultado.stderr).toMatch(/no puede sobrescribir/i);
  });

  it("rechaza parámetros duplicados que el driver resolvería por precedencia", () => {
    const ownerDuplicado = `${owner}?sslmode=verify-full&sslmode=disable`;
    const appDuplicado = `${app}?sslmode=verify-full&sslmode=disable`;

    expect(() =>
      resolveE2eDatabaseUrls({
        NODE_ENV: "test",
        DATABASE_URL: ownerDuplicado,
        APP_DATABASE_URL: appDuplicado,
        E2E_DATABASE_URL: ownerDuplicado,
        E2E_APP_DATABASE_URL: appDuplicado,
      }),
    ).toThrow(/duplicado/i);

    const resultado = runRootGuard({
      DATABASE_URL: ownerDuplicado,
      APP_DATABASE_URL: appDuplicado,
    });
    expect(resultado.status).not.toBe(0);
    expect(resultado.stderr).toMatch(/duplicado/i);
  });

  it("rechaza GUC arbitrarias que el driver enviaría al servidor", () => {
    const ownerConGuc = `${owner}?session_replication_role=replica`;
    const appConGuc = `${app}?session_replication_role=replica`;

    expect(() =>
      resolveE2eDatabaseUrls({
        NODE_ENV: "test",
        DATABASE_URL: ownerConGuc,
        APP_DATABASE_URL: appConGuc,
        E2E_DATABASE_URL: ownerConGuc,
        E2E_APP_DATABASE_URL: appConGuc,
      }),
    ).toThrow(/no admite el parámetro/i);

    const resultado = runRootGuard({
      DATABASE_URL: ownerConGuc,
      APP_DATABASE_URL: appConGuc,
    });
    expect(resultado.status).not.toBe(0);
    expect(resultado.stderr).toMatch(/no admite el parámetro/i);
  });

  it("rechaza destinos multi-host no cubiertos por un único preflight", () => {
    const ownerMultiHost =
      "postgres://owner:secret@db-a,db-b:5432/alertas_test";
    const appMultiHost =
      "postgres://app_role:secret@db-a,db-b:5432/alertas_test";

    expect(() =>
      resolveE2eDatabaseUrls({
        NODE_ENV: "test",
        DATABASE_URL: ownerMultiHost,
        APP_DATABASE_URL: appMultiHost,
        E2E_DATABASE_URL: ownerMultiHost,
        E2E_APP_DATABASE_URL: appMultiHost,
      }),
    ).toThrow(/único host/i);

    const resultado = runRootGuard({
      DATABASE_URL: ownerMultiHost,
      APP_DATABASE_URL: appMultiHost,
    });
    expect(resultado.status).not.toBe(0);
    expect(resultado.stderr).toMatch(/único host/i);
  });

  it("normaliza correctamente localhost IPv6 para el override local", () => {
    const ownerIpv6 = "postgres://owner:secret@[::1]:5432/alertas";
    const appIpv6 = "postgres://app_role:secret@[::1]:5432/alertas";

    expect(
      resolveE2eDatabaseUrls({
        NODE_ENV: "test",
        DATABASE_URL: ownerIpv6,
        APP_DATABASE_URL: appIpv6,
        E2E_DATABASE_URL: ownerIpv6,
        E2E_APP_DATABASE_URL: appIpv6,
        ALLOW_TEST_DATABASE_MUTATION: "true",
      }),
    ).toEqual({ ownerUrl: ownerIpv6, appUrl: appIpv6 });
  });
});
