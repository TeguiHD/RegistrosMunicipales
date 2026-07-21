import postgres, { type Sql } from "postgres";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";

const FORBIDDEN_CONNECTION_PARAMETERS = new Set([
  "database",
  "user",
  "role",
  "session_authorization",
  "options",
  "search_path",
]);
const ALLOWED_CONNECTION_PARAMETERS = new Set(["sslmode"]);

export function assertSafePostgresConnectionUrl(
  connectionString: string,
  name = "URL PostgreSQL",
): URL {
  if (connectionString !== connectionString.trim()) {
    throw new Error(`${name} debe ser una URL canónica sin espacios`);
  }
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error(`${name} no es una URL PostgreSQL válida`);
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error(`${name} debe usar el protocolo PostgreSQL`);
  }
  if (!url.hostname) {
    throw new Error(`${name} debe declarar un host explícito`);
  }
  let decodedUsername: string;
  let decodedHostname: string;
  try {
    decodedUsername = decodeURIComponent(url.username);
    decodedHostname = decodeURIComponent(url.hostname);
    decodeURIComponent(url.password);
  } catch {
    throw new Error(`${name} contiene credenciales o hostname ambiguos`);
  }
  if (!decodedUsername) {
    throw new Error(`${name} debe declarar un usuario explícito`);
  }
  if (decodedHostname.includes(",")) {
    throw new Error(
      `${name} debe declarar un único host; el preflight no admite failover multi-host`,
    );
  }
  if (url.hash) {
    throw new Error(`${name} no admite fragmentos`);
  }
  if (!/^\/[^/]+$/.test(url.pathname) || url.pathname.includes("%")) {
    throw new Error(
      `${name} debe declarar una base simple, sin escapes ni barras ambiguas`,
    );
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
  return url;
}

export function assertRuntimePostgresConnectionUrl(
  connectionString: string,
  name = "URL PostgreSQL",
  nodeEnv = process.env.NODE_ENV,
): URL {
  const url = assertSafePostgresConnectionUrl(connectionString, name);
  if (
    nodeEnv !== "development" &&
    nodeEnv !== "test" &&
    nodeEnv !== "production"
  ) {
    throw new Error(
      "NODE_ENV debe ser development, test o production explícitamente",
    );
  }
  if (
    nodeEnv === "production" &&
    url.searchParams.get("sslmode") !== "verify-full"
  ) {
    throw new Error(
      `${name} debe exigir TLS verificable (sslmode=verify-full) en producción`,
    );
  }
  return url;
}

export function createDbClient(connectionString: string): {
  sql: Sql;
  db: PostgresJsDatabase;
} {
  assertRuntimePostgresConnectionUrl(connectionString);
  const sql = postgres(connectionString, { max: 10 });
  const db = drizzle({ client: sql });
  return { sql, db };
}
