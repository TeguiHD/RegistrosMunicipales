import { createDbClient } from "@plataforma/db";
import {
  afirmarMismoDestinoDatabase,
  afirmarRolMantenimiento,
  afirmarVerificacionNoVacia,
  type FilaAuditoriaV1,
  type IdentidadRolMantenimiento,
  verificarCadenaV1,
} from "./auditoria-v1-verifier.js";

async function main(): Promise<void> {
  const maintenanceUrl = process.env["AUDIT_MAINTENANCE_DATABASE_URL"]?.trim();
  const ownerUrl = process.env["DATABASE_URL"]?.trim();
  if (!maintenanceUrl || !ownerUrl) {
    throw new Error(
      "AUDIT_MAINTENANCE_DATABASE_URL y DATABASE_URL son obligatorias para verificar auditoría v1",
    );
  }
  const destino = afirmarMismoDestinoDatabase(maintenanceUrl, ownerUrl);
  const { sql } = createDbClient(maintenanceUrl);
  try {
    const resumen = await sql.begin(async (tx) => {
      // Mantener todas las comprobaciones y filas en un snapshot coherente,
      // incluso si otro proceso todavía intenta escribir durante el preflight.
      await tx`
        SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY
      `;
      const identidades = (await tx`
        SELECT
          rolsuper,
          rolbypassrls
        FROM pg_roles
        WHERE rolname = current_user
      `) as unknown as IdentidadRolMantenimiento[];
      afirmarRolMantenimiento(identidades[0]);

      // Tripwire deliberado: PostgreSQL debe fallar, no devolver una cadena
      // parcial, si un cambio futuro alcanza una tabla FORCE RLS sin privilegio.
      // Toda la lectura comparte esta conexión/transacción; un SET sobre el
      // pool suelto no garantizaría que la consulta siguiente lo heredase.
      await tx`SET LOCAL row_security = off`;
      await tx`SET LOCAL search_path = pg_catalog, public`;

      const identidadDestino = await tx`
        SELECT
          current_database() AS database,
          inet_server_addr()::text AS server_address,
          inet_server_port() AS server_port
      `;
      if (identidadDestino[0]?.["database"] !== destino.database) {
        throw new Error(
          "la conexión de mantenimiento no alcanzó la base declarada en la URL",
        );
      }

      const columnas = await tx`
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'bitacora_auditoria'
          AND column_name = 'hash_version'
      `;
      if (columnas.length > 0) {
        const versiones = await tx`
          SELECT hash_version, count(*)::integer AS total
          FROM public.bitacora_auditoria
          GROUP BY hash_version
          ORDER BY hash_version
        `;
        const noV1 = versiones.filter((fila) => fila["hash_version"] !== 1);
        if (noV1.length > 0) {
          throw new Error(
            "la verificación previa esperaba sólo historia v1; se encontraron otras versiones",
          );
        }
      }

      const filas = (columnas.length > 0
        ? await tx`
              SELECT
                id::text,
                tenant_id AS "tenantId",
                actor_id AS "actorId",
                accion,
                recurso,
                datos,
                prev_hash AS "prevHash",
                hash
              FROM public.bitacora_auditoria
              WHERE hash_version = 1
            `
        : await tx`
              SELECT
                id::text,
                tenant_id AS "tenantId",
                actor_id AS "actorId",
                accion,
                recurso,
                datos,
                prev_hash AS "prevHash",
                hash
              FROM public.bitacora_auditoria
            `) as unknown as FilaAuditoriaV1[];

      afirmarVerificacionNoVacia(
        filas.length,
        process.env["ALLOW_EMPTY_AUDIT_VERIFICATION"] === "true",
      );
      process.stdout.write(
        `Destino confirmado: database=${destino.database} ` +
          `server=${String(identidadDestino[0]?.["server_address"])}:` +
          `${String(identidadDestino[0]?.["server_port"])}.\n`,
      );
      return verificarCadenaV1(filas);
    });
    process.stdout.write(
      `Auditoría v1 verificada: ${resumen.eventos} eventos, ${resumen.tenants} tenants.\n`,
    );
  } finally {
    await sql.end();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
