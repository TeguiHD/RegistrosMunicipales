interface DatabaseTestEnvironment {
  [key: string]: string | undefined;
}

interface DatabaseTarget {
  database: string;
  host: string;
  port: string;
  username: string;
}

const FORBIDDEN_CONNECTION_PARAMETERS = new Set([
  "database",
  "user",
  "role",
  "session_authorization",
  "options",
  "search_path",
]);
const ALLOWED_CONNECTION_PARAMETERS = new Set(["sslmode"]);

function required(env: DatabaseTestEnvironment, name: string): string {
  const value = env[name]?.trim();
  if (!value) {
    throw new Error(
      `${name} es obligatoria para autorizar explícitamente el E2E con BD`,
    );
  }
  return value;
}

function parseTarget(value: string, name: string): DatabaseTarget {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} no es una URL PostgreSQL válida`);
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error(`${name} debe usar el protocolo PostgreSQL`);
  }
  if (!url.hostname) {
    throw new Error(`${name} debe declarar un host explícito`);
  }
  let decodedHostname: string;
  let username: string;
  try {
    username = decodeURIComponent(url.username);
    decodedHostname = decodeURIComponent(url.hostname);
    decodeURIComponent(url.password);
  } catch {
    throw new Error(`${name} contiene credenciales o hostname ambiguos`);
  }
  if (!username) {
    throw new Error(`${name} debe declarar un usuario explícito`);
  }
  if (decodedHostname.includes(",")) {
    throw new Error(`${name} debe declarar un único host`);
  }
  if (url.hash) {
    throw new Error(`${name} no admite fragmentos`);
  }
  const seenParameters = new Set<string>();
  for (const key of url.searchParams.keys()) {
    const normalizedKey = key.toLowerCase();
    if (seenParameters.has(normalizedKey)) {
      throw new Error(`${name} no admite el parámetro duplicado '${key}'`);
    }
    seenParameters.add(normalizedKey);
    if (FORBIDDEN_CONNECTION_PARAMETERS.has(normalizedKey)) {
      throw new Error(
        `${name} no puede sobrescribir '${key}' desde query parameters`,
      );
    }
    if (!ALLOWED_CONNECTION_PARAMETERS.has(normalizedKey)) {
      throw new Error(`${name} no admite el parámetro de conexión '${key}'`);
    }
  }
  if (!/^\/[^/]+$/.test(url.pathname) || url.pathname.includes("%")) {
    throw new Error(
      `${name} debe declarar una base simple, sin escapes ni barras ambiguas`,
    );
  }
  const database = url.pathname.slice(1);
  return {
    database,
    host: url.hostname.toLowerCase().replace(/^\[|\]$/g, ""),
    port: url.port || "5432",
    username,
  };
}

function sameTarget(a: DatabaseTarget, b: DatabaseTarget): boolean {
  return (
    a.database === b.database &&
    a.host === b.host &&
    a.port === b.port &&
    a.username === b.username
  );
}

export function resolveE2eDatabaseUrls(env: DatabaseTestEnvironment): {
  ownerUrl: string;
  appUrl: string;
} {
  if (env["NODE_ENV"] === "production") {
    throw new Error("Los E2E con escritura no pueden correr en producción");
  }
  if (env["NODE_ENV"] !== "test") {
    throw new Error(
      "NODE_ENV=test es obligatorio para ejecutar E2E con escritura",
    );
  }

  const ownerUrl = required(env, "DATABASE_URL");
  const appUrl = required(env, "APP_DATABASE_URL");
  const e2eOwnerUrl = required(env, "E2E_DATABASE_URL");
  const e2eAppUrl = required(env, "E2E_APP_DATABASE_URL");
  const owner = parseTarget(ownerUrl, "DATABASE_URL");
  const app = parseTarget(appUrl, "APP_DATABASE_URL");

  if (
    !sameTarget(owner, parseTarget(e2eOwnerUrl, "E2E_DATABASE_URL")) ||
    !sameTarget(app, parseTarget(e2eAppUrl, "E2E_APP_DATABASE_URL"))
  ) {
    throw new Error(
      "Las URLs E2E deben apuntar al mismo destino configurado para la aplicación",
    );
  }
  if (
    owner.database !== app.database ||
    owner.host !== app.host ||
    owner.port !== app.port
  ) {
    throw new Error(
      "DATABASE_URL y APP_DATABASE_URL deben apuntar a la misma base E2E",
    );
  }
  if (app.username !== "app_role" || owner.username === app.username) {
    throw new Error(
      "APP_DATABASE_URL debe usar app_role y DATABASE_URL un rol de conexión distinto",
    );
  }

  const tieneNombreTest = /(^|[_-])(test|ci)([_-]|$)/i.test(owner.database);
  const hostsLocales = new Set(["localhost", "127.0.0.1", "::1"]);
  const overrideSolicitado = env["ALLOW_TEST_DATABASE_MUTATION"] === "true";
  const overrideLocal =
    overrideSolicitado &&
    hostsLocales.has(owner.host) &&
    hostsLocales.has(app.host);
  if (overrideSolicitado && !overrideLocal) {
    throw new Error(
      "ALLOW_TEST_DATABASE_MUTATION=true sólo puede usarse contra localhost",
    );
  }
  if (!tieneNombreTest && !overrideLocal) {
    throw new Error(
      "El E2E requiere una base dedicada con 'test' en el nombre; " +
        "ALLOW_TEST_DATABASE_MUTATION=true habilita conscientemente una base local compartida",
    );
  }

  return { ownerUrl, appUrl };
}
