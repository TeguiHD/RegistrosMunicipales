import { Inject, Injectable } from "@nestjs/common";
import { withTenant } from "@plataforma/db";
import type { Sql } from "postgres";
import { APP_SQL } from "../../shared/db/index.js";
import {
  calcularHashNormalizado,
  type EntradaAuditoriaPersistible,
} from "./auditoria-hash.js";

interface FilaHash {
  hash: string;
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
    return withTenant(this.sql, entrada.tenantId, async (tx) => {
      await this.afirmarReadCommitted(tx);
      await tx`
        SELECT pg_advisory_xact_lock(
          hashtextextended(${"auditoria:" + entrada.tenantId}, 0::bigint)
        )
      `;

      const hojas = await tx<FilaHash[]>`
        SELECT evento.hash
        FROM bitacora_auditoria AS evento
        WHERE evento.tenant_id = ${entrada.tenantId}
          AND NOT EXISTS (
            SELECT 1
            FROM bitacora_auditoria AS siguiente
            WHERE siguiente.tenant_id = evento.tenant_id
              AND siguiente.prev_hash = evento.hash
          )
        LIMIT 2
      `;

      let prevHash: string | null;
      if (hojas.length === 1) {
        prevHash = hojas[0]?.hash ?? null;
      } else if (hojas.length > 1) {
        throw new Error(
          "cadena de auditoría corrupta: existe más de un leaf para el tenant",
        );
      } else {
        const existentes = await tx`
          SELECT 1
          FROM bitacora_auditoria
          WHERE tenant_id = ${entrada.tenantId}
          LIMIT 1
        `;
        if (existentes.length > 0) {
          throw new Error(
            "cadena de auditoría corrupta: contiene filas pero no tiene leaf",
          );
        }
        prevHash = null;
      }

      const hash = calcularHashNormalizado(prevHash, entrada);
      // La validación/copia profunda ya ocurrió antes de entrar al repository.
      // Serializar ese mismo árbol evita cualquier coerción truthy/falsy y el
      // cast explícito preserva escalares JSON (false, 0 y "").
      const datosJson =
        entrada.datos === null ? null : JSON.stringify(entrada.datos);
      await tx`
        INSERT INTO bitacora_auditoria (
          tenant_id,
          actor_id,
          accion,
          recurso,
          datos,
          prev_hash,
          hash
        )
        VALUES (
          ${entrada.tenantId},
          ${entrada.actorId},
          ${entrada.accion},
          ${entrada.recurso},
          CAST(${datosJson} AS jsonb),
          ${prevHash},
          ${hash}
        )
      `;
      return { hash };
    });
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
