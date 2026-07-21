import { assertRuntimePostgresConnectionUrl } from "./client.js";

const DEVELOPMENT_DATABASE_URL =
  "postgres://alertas:alertas_dev@localhost:5432/alertas";

/**
 * Resuelve la conexión owner usada exclusivamente por Drizzle Kit.
 *
 * La configuración de migraciones se carga fuera del runtime de la API, por
 * lo que debe aplicar explícitamente las mismas barreras de entorno y TLS.
 */
export function resolveMigrationDatabaseUrl(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const configured = env["DATABASE_URL"];
  const value = configured?.trim() ? configured : DEVELOPMENT_DATABASE_URL;

  if (!configured?.trim() && env["NODE_ENV"] === "production") {
    throw new Error(
      "DATABASE_URL es obligatoria para ejecutar migraciones en producción",
    );
  }

  assertRuntimePostgresConnectionUrl(value, "DATABASE_URL", env["NODE_ENV"]);
  return value;
}
