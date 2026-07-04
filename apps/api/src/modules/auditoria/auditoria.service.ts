import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";

export interface EntradaAuditoria { accion: string; recurso: string; datos?: unknown; }

@Injectable()
export class AuditoriaService {
  calcularHash(prevHash: string | null, entrada: EntradaAuditoria): string {
    const payload = JSON.stringify({ prevHash, accion: entrada.accion, recurso: entrada.recurso, datos: entrada.datos ?? null });
    return createHash("sha256").update(payload).digest("hex");
  }
}
