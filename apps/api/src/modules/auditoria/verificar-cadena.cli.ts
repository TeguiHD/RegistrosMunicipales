import { createDbClient } from "@plataforma/db";
import {
  type CabezaAuditoriaPersistida,
  type FilaAuditoriaPersistida,
  verificarCadenaAuditoria,
} from "./auditoria-chain-verifier.js";
import {
  afirmarMismoDestinoDatabase,
  afirmarRolMantenimiento,
  afirmarVerificacionNoVacia,
  type IdentidadRolMantenimiento,
} from "./auditoria-v1-verifier.js";

async function main(): Promise<void> {
  const maintenanceUrl = process.env["AUDIT_MAINTENANCE_DATABASE_URL"]?.trim();
  const ownerUrl = process.env["DATABASE_URL"]?.trim();
  if (!maintenanceUrl || !ownerUrl) {
    throw new Error(
      "AUDIT_MAINTENANCE_DATABASE_URL y DATABASE_URL son obligatorias para verificar auditoría",
    );
  }
  const destino = afirmarMismoDestinoDatabase(maintenanceUrl, ownerUrl);
  const { sql } = createDbClient(maintenanceUrl);

  try {
    const resultado = await sql.begin(async (tx) => {
      // Filas y cabezas deben provenir del mismo snapshot. En READ COMMITTED,
      // un INSERT concurrente entre ambos SELECT produciría un falso positivo.
      await tx`
        SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY
      `;
      const identidades = (await tx`
        SELECT rolsuper, rolbypassrls
        FROM pg_roles
        WHERE rolname = current_user
      `) as unknown as IdentidadRolMantenimiento[];
      afirmarRolMantenimiento(identidades[0]);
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

      const filas = (await tx`
        SELECT
          id::text,
          tenant_id AS "tenantId",
          actor_id AS "actorId",
          accion,
          recurso,
          datos,
          prev_hash AS "prevHash",
          hash,
          hash_version AS "hashVersion",
          to_char(
            date_trunc(
              'milliseconds',
              created_at AT TIME ZONE 'UTC'
            ),
            'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
          ) AS "createdAt",
          created_at = date_trunc(
            'milliseconds',
            created_at
          ) AS "createdAtIsCanonical"
        FROM public.bitacora_auditoria
      `) as unknown as FilaAuditoriaPersistida[];
      const cabezas = (await tx`
        SELECT
          tenant_id AS "tenantId",
          head_hash AS "headHash"
        FROM public.auditoria_cadena_cabeza
      `) as unknown as CabezaAuditoriaPersistida[];

      afirmarVerificacionNoVacia(
        filas.length,
        process.env["ALLOW_EMPTY_AUDIT_VERIFICATION"] === "true",
      );
      return {
        identidadDestino: identidadDestino[0],
        resumen: verificarCadenaAuditoria(filas, cabezas),
      };
    });

    process.stdout.write(
      `Destino confirmado: database=${destino.database} ` +
        `server=${String(resultado.identidadDestino?.["server_address"])}:` +
        `${String(resultado.identidadDestino?.["server_port"])}.\n` +
        `Auditoría verificada: ${resultado.resumen.eventos} eventos, ` +
        `${resultado.resumen.tenants} tenants, ` +
        `v1=${resultado.resumen.version1}, ` +
        `v2=${resultado.resumen.version2}.\n`,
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
