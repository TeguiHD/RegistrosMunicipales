import { Inject, Injectable } from "@nestjs/common";
import {
  calcularHashNormalizado,
  normalizarEntradaAuditoria,
  normalizarEntradaPersistible,
  type EntradaAuditoria,
} from "./auditoria-hash.js";
import { AuditoriaRepository } from "./auditoria.repository.js";

export type { EntradaAuditoria } from "./auditoria-hash.js";

@Injectable()
export class AuditoriaService {
  constructor(
    @Inject(AuditoriaRepository)
    private readonly repository: AuditoriaRepository,
  ) {}

  /**
   * La cadena de hashes protege la integridad de la SECUENCIA: nadie puede
   * alterar o reordenar entradas pasadas sin romper la cadena, incluida la
   * atribución tenant/actor de cada entrada (van dentro del payload hasheado).
   *
   * Lo que NO protege: un caller con permiso de INSERT legítimo puede
   * registrar una entrada NUEVA con atribución falsa. Por eso los callers
   * HTTP deben obtener tenantId/actorId de la sesión verificada, nunca del
   * body, params o headers enviados por el cliente.
   *
   * El repository serializa el leaf por tenant con un advisory lock; sin ese
   * protocolo dos inserts concurrentes podrían compartir prevHash y bifurcar
   * la cadena.
   */
  calcularHash(prevHash: string | null, entrada: EntradaAuditoria): string {
    return calcularHashNormalizado(
      prevHash,
      normalizarEntradaAuditoria(entrada),
    );
  }

  async registrar(
    entrada: EntradaAuditoria & { tenantId: string; actorId: string },
  ): Promise<{ hash: string }> {
    return this.repository.registrar(normalizarEntradaPersistible(entrada));
  }
}
