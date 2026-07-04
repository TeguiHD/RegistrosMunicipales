import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";

export interface EntradaAuditoria {
  accion: string;
  recurso: string;
  datos?: unknown;
  tenantId?: string;
  actorId?: string;
}

@Injectable()
export class AuditoriaService {
  /**
   * La cadena de hashes protege la integridad de la SECUENCIA: nadie puede
   * alterar o reordenar entradas pasadas sin romper la cadena, incluida la
   * atribución tenant/actor de cada entrada (van dentro del payload hasheado).
   *
   * Lo que NO protege: un caller con permiso de INSERT legítimo puede seguir
   * registrando una entrada NUEVA con atribución falsa (tenantId/actorId que
   * no le corresponden) — la cadena la encadenaría igual, honestamente, con
   * esos datos falsos. Impedir eso es responsabilidad de la capa de
   * aplicación: registrar() (SP-2) debe tomar tenantId/actorId de la sesión
   * ya verificada (JWT/contexto de request), JAMÁS de un campo enviado por
   * el cliente.
   *
   * Además, registrar() (SP-2) debe serializar el head de la cadena por
   * tenant (SELECT ... FOR UPDATE del último hash, o un advisory lock) —
   * inserts concurrentes sobre el mismo tenant sin esa serialización
   * bifurcarían la cadena (dos entradas calculando su hash contra el mismo
   * prevHash).
   */
  calcularHash(prevHash: string | null, entrada: EntradaAuditoria): string {
    const payload = JSON.stringify({
      prevHash,
      tenantId: entrada.tenantId ?? null,
      actorId: entrada.actorId ?? null,
      accion: entrada.accion,
      recurso: entrada.recurso,
      datos: entrada.datos ?? null,
    });
    return createHash("sha256").update(payload).digest("hex");
  }
}
