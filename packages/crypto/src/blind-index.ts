import { createHmac } from "node:crypto";

// Separador de unidad (0x1f): no aparece en texto normal, evita ambigüedad
// al concatenar contexto + valor (p.ej. "ctx" + "\x1fresto" vs "ctxresto").
const UNIT_SEPARATOR = "\x1f";

/**
 * Genera un índice ciego (HMAC-SHA256) para permitir búsquedas exactas sobre
 * campos cifrados sin exponer el valor en claro.
 *
 * `context` aplica separación de dominio: el mismo valor con la misma clave
 * produce digests distintos según el contexto (p.ej. "persona.rut" vs
 * "persona.telefono"), evitando correlación entre columnas.
 */
export function blindIndex(value: string, hmacKey: Buffer, context?: string): string {
  const normalizado = value.trim().toLowerCase();
  const input = context !== undefined ? `${context}${UNIT_SEPARATOR}${normalizado}` : normalizado;
  return createHmac("sha256", hmacKey).update(input).digest("base64url");
}
