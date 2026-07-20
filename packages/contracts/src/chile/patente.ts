import { z } from "zod";

// Formatos vigentes en Chile (tras normalizar a [A-Z0-9]):
//   Auto nuevo:    4 letras + 2 dígitos   (BFDR12)
//   Auto antiguo:  2 letras + 4 dígitos   (AB1234)
//   Moto nueva:    3 letras + 2 dígitos   (ABC12)
//   Moto antigua:  2 letras + 3 dígitos   (AB123)
const FORMATOS = [/^[A-Z]{4}\d{2}$/, /^[A-Z]{2}\d{4}$/, /^[A-Z]{3}\d{2}$/, /^[A-Z]{2}\d{3}$/];

export function normalizarPatente(patente: string): string {
  return patente.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function esPatenteValida(patente: string): boolean {
  const n = normalizarPatente(patente);
  return FORMATOS.some((re) => re.test(n));
}

export const patenteSchema = z
  .string()
  .transform(normalizarPatente)
  .refine(esPatenteValida, { message: "Patente chilena inválida" });
