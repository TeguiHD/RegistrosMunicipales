import { assertRuntimePostgresConnectionUrl } from "@plataforma/db";

const DATABASE_URL_DEV =
  "postgres://alertas:alertas_dev@localhost:5432/alertas";
const APP_DATABASE_URL_DEV =
  "postgres://app_role:app_dev@localhost:5432/alertas";

/**
 * Lee una variable de entorno con un valor local explícito.
 *
 * Los fallbacks existen sólo cuando NODE_ENV declara explícitamente
 * development o test. Un entorno ausente/mal escrito también falla cerrado:
 * no debe convertir un despliegue real en "desarrollo" por accidente.
 */
export function envODevFallback(
  nombre: string,
  valorDev: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const nodeEnv = env["NODE_ENV"];
  if (
    nodeEnv !== "development" &&
    nodeEnv !== "test" &&
    nodeEnv !== "production"
  ) {
    throw new Error(
      "NODE_ENV debe ser development, test o production explícitamente",
    );
  }

  const valor = env[nombre];
  if (valor?.trim()) return valor;

  if (nodeEnv === "development" || nodeEnv === "test") {
    return valorDev;
  }

  throw new Error(
    `${nombre} es obligatoria fuera de development/test explícito`,
  );
}

interface DatabaseTarget {
  database: string;
  host: string;
  port: string;
  username: string;
}

function databaseTarget(url: URL): DatabaseTarget {
  return {
    database: url.pathname.slice(1),
    host: url.hostname.toLowerCase().replace(/^\[|\]$/g, ""),
    port: url.port || "5432",
    username: decodeURIComponent(url.username),
  };
}

/**
 * Evita combinar identidad/sesiones de una instancia con datos de dominio de
 * otra. Las credenciales deben diferir, pero host, puerto y base deben ser los
 * mismos.
 */
export function assertApplicationDatabaseTargets(
  env: NodeJS.ProcessEnv = process.env,
): { ownerUrl: string; appUrl: string } {
  const ownerUrl = envODevFallback("DATABASE_URL", DATABASE_URL_DEV, env);
  const appUrl = envODevFallback("APP_DATABASE_URL", APP_DATABASE_URL_DEV, env);
  const owner = databaseTarget(
    assertRuntimePostgresConnectionUrl(
      ownerUrl,
      "DATABASE_URL",
      env["NODE_ENV"],
    ),
  );
  const app = databaseTarget(
    assertRuntimePostgresConnectionUrl(
      appUrl,
      "APP_DATABASE_URL",
      env["NODE_ENV"],
    ),
  );

  if (
    owner.database !== app.database ||
    owner.host !== app.host ||
    owner.port !== app.port
  ) {
    throw new Error(
      "DATABASE_URL y APP_DATABASE_URL deben apuntar al mismo host, puerto y base",
    );
  }
  if (app.username !== "app_role" || owner.username === app.username) {
    throw new Error(
      "APP_DATABASE_URL debe usar app_role y DATABASE_URL un rol de conexión distinto",
    );
  }
  return { ownerUrl, appUrl };
}
