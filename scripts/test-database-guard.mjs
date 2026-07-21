function required(env, name) {
  const value = env[name]?.trim();
  if (!value) {
    throw new Error(
      `${name} es obligatoria para ejecutar tests que acceden a PostgreSQL`,
    );
  }
  return value;
}

function target(value, name) {
  let url;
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
  let decodedHostname;
  let username;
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
  const forbidden = new Set([
    "database",
    "user",
    "role",
    "session_authorization",
    "options",
    "search_path",
  ]);
  const allowed = new Set(["sslmode"]);
  const seenParameters = new Set();
  for (const key of url.searchParams.keys()) {
    const normalizedKey = key.toLowerCase();
    if (seenParameters.has(normalizedKey)) {
      throw new Error(`${name} no admite el parámetro duplicado '${key}'`);
    }
    seenParameters.add(normalizedKey);
    if (forbidden.has(normalizedKey)) {
      throw new Error(
        `${name} no puede sobrescribir '${key}' desde query parameters`,
      );
    }
    if (!allowed.has(normalizedKey)) {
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

export function assertTestDatabase(env = process.env) {
  if (env.NODE_ENV === "production") {
    throw new Error("Los tests con escritura no pueden correr en producción");
  }
  if (env.NODE_ENV !== "test") {
    throw new Error(
      "NODE_ENV=test es obligatorio para ejecutar tests con escritura",
    );
  }

  const owner = target(required(env, "DATABASE_URL"), "DATABASE_URL");
  const app = target(required(env, "APP_DATABASE_URL"), "APP_DATABASE_URL");
  if (
    owner.database !== app.database ||
    owner.host !== app.host ||
    owner.port !== app.port
  ) {
    throw new Error(
      "DATABASE_URL y APP_DATABASE_URL deben apuntar a la misma base de test",
    );
  }
  if (app.username !== "app_role" || owner.username === app.username) {
    throw new Error(
      "APP_DATABASE_URL debe usar app_role y DATABASE_URL un rol de conexión distinto",
    );
  }

  const dedicated = /(^|[_-])(test|ci)([_-]|$)/i.test(owner.database);
  const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);
  const overrideSolicitado = env.ALLOW_TEST_DATABASE_MUTATION === "true";
  const override =
    overrideSolicitado &&
    localHosts.has(owner.host) &&
    localHosts.has(app.host);
  if (overrideSolicitado && !override) {
    throw new Error(
      "ALLOW_TEST_DATABASE_MUTATION=true sólo puede usarse contra localhost",
    );
  }
  if (!dedicated && !override) {
    throw new Error(
      "Los tests con PostgreSQL requieren una base dedicada con 'test' o " +
        "'ci' en el nombre; ALLOW_TEST_DATABASE_MUTATION=true habilita " +
        "conscientemente una base local compartida",
    );
  }
}
