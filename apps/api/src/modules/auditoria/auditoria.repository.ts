import { Inject, Injectable } from "@nestjs/common";
import { withTenant } from "@plataforma/db";
import type { Sql } from "postgres";
import { APP_SQL, type TenantTransaction } from "../../shared/db/index.js";
import {
  calcularHashPersistidoNormalizado,
  HASH_VERSION_ACTUAL,
  type EntradaAuditoriaPersistible,
} from "./auditoria-hash.js";

interface FilaHead {
  headHash: string;
}

interface MetadatosFila {
  id: string;
  createdAt: string;
}

@Injectable()
export class AuditoriaRepository {
  constructor(@Inject(APP_SQL) private readonly sql: Sql) {}

  /**
   * Persiste un evento en una cadena por tenant.
   *
   * READ COMMITTED es parte del protocolo: el SELECT posterior al advisory
   * lock debe adquirir un snapshot nuevo que vea el commit del escritor
   * anterior. Se comprueba en runtime para fallar cerrado si el despliegue
   * cambia el aislamiento por defecto.
   */
  async registrar(
    entrada: EntradaAuditoriaPersistible,
  ): Promise<{ hash: string }> {
    return withTenant(this.sql, entrada.tenantId, (tx) =>
      this.registrarConSql(tx, entrada),
    );
  }

  /**
   * Variante para una unidad de trabajo de dominio ya abierta con
   * `TenantUnitOfWork`; se comprueba también el contexto de PostgreSQL para que
   * mutación y auditoría puedan confirmar o revertir juntas.
   */
  async registrarEn(
    transaction: TenantTransaction,
    entrada: EntradaAuditoriaPersistible,
  ): Promise<{ hash: string }> {
    if (transaction.tenantId !== entrada.tenantId) {
      throw new Error(
        "La transacción y la auditoría pertenecen a tenants distintos",
      );
    }
    return this.registrarConSql(transaction.sql, entrada);
  }

  private async registrarConSql(
    tx: Sql,
    entrada: EntradaAuditoriaPersistible,
  ): Promise<{ hash: string }> {
    await this.afirmarContexto(tx, entrada.tenantId);
    await this.afirmarReadCommitted(tx);
    await tx`
      SELECT pg_advisory_xact_lock(
        hashtextextended(${"auditoria:" + entrada.tenantId}, 0::bigint)
      )
    `;

    const cabezas = await tx<FilaHead[]>`
      SELECT head_hash AS "headHash"
      FROM public.auditoria_cadena_cabeza
      WHERE tenant_id = ${entrada.tenantId}
    `;
    const prevHash = cabezas[0]?.headHash ?? null;
    if (prevHash === null) {
      const existentes = await tx`
        SELECT 1
        FROM public.bitacora_auditoria
        WHERE tenant_id = ${entrada.tenantId}
        LIMIT 1
      `;
      if (existentes.length > 0) {
        throw new Error(
          "cadena de auditoría corrupta: contiene eventos pero no tiene head",
        );
      }
    }

    const filasMetadata = await tx<MetadatosFila[]>`
      SELECT
        gen_random_uuid()::text AS id,
        to_char(
          date_trunc(
            'milliseconds',
            clock_timestamp() AT TIME ZONE 'UTC'
          ),
          'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
        ) AS "createdAt"
    `;
    const metadata = filasMetadata[0];
    if (!metadata) {
      throw new Error("PostgreSQL no generó metadata para la auditoría");
    }
    const metadatosHash = {
      id: metadata.id,
      createdAt: metadata.createdAt,
      hashVersion: HASH_VERSION_ACTUAL,
    } as const;
    const hash = calcularHashPersistidoNormalizado(
      prevHash,
      entrada,
      metadatosHash,
    );

    // La validación/copia profunda ya ocurrió antes de entrar al repository.
    // Serializar ese mismo árbol evita cualquier coerción truthy/falsy y el
    // cast explícito preserva escalares JSON (false, 0 y "").
    const datosJson =
      entrada.datos === null ? null : JSON.stringify(entrada.datos);
    await tx`
      INSERT INTO public.bitacora_auditoria (
        id,
        tenant_id,
        actor_id,
        accion,
        recurso,
        datos,
        prev_hash,
        hash,
        hash_version,
        created_at
      )
      VALUES (
        ${metadata.id}::uuid,
        ${entrada.tenantId},
        ${entrada.actorId},
        ${entrada.accion},
        ${entrada.recurso},
        CAST(${datosJson} AS jsonb),
        ${prevHash},
        ${hash},
        ${HASH_VERSION_ACTUAL},
        ${metadatosHash.createdAt}::timestamptz
      )
    `;
    return { hash };
  }

  private async afirmarContexto(tx: Sql, tenantId: string): Promise<void> {
    const contexto = await tx`
      SELECT current_setting('app.tenant_id', true) AS tenant_id
    `;
    if (contexto[0]?.["tenant_id"] !== tenantId) {
      throw new Error(
        "AuditoriaRepository requiere una transacción del tenant verificado",
      );
    }
  }

  private async afirmarReadCommitted(tx: Sql): Promise<void> {
    const aislamiento = await tx`SHOW transaction_isolation`;
    if (aislamiento[0]?.["transaction_isolation"] !== "read committed") {
      throw new Error(
        "AuditoriaRepository requiere aislamiento READ COMMITTED",
      );
    }
  }
}
