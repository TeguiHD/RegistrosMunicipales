import { z } from "zod";

/** Extrae cuerpo (dígitos) y DV (0-9/K) de cualquier variante de formato. */
function partir(rut: string): { cuerpo: string; dv: string } | null {
  const limpio = rut.replace(/[.\s-]/g, "").toUpperCase();
  if (limpio.length < 2) return null;
  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);
  if (!/^\d+$/.test(cuerpo)) return null;
  if (!/^[0-9K]$/.test(dv)) return null;
  return { cuerpo, dv };
}

/** Dígito verificador por módulo 11 (serie de multiplicadores 2..7). */
function calcularDv(cuerpo: string): string {
  let suma = 0;
  let mult = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo[i]) * mult;
    mult = mult === 7 ? 2 : mult + 1;
  }
  const resto = 11 - (suma % 11);
  if (resto === 11) return "0";
  if (resto === 10) return "K";
  return String(resto);
}

export function esRutValido(rut: string): boolean {
  const partes = partir(rut);
  if (partes === null) return false;
  return calcularDv(partes.cuerpo) === partes.dv;
}

export function canonicalizarRut(rut: string): string {
  const partes = partir(rut);
  if (partes === null) throw new Error(`RUT irrecuperable: ${rut}`);
  return `${partes.cuerpo}-${partes.dv}`;
}

export const rutSchema = z
  .string()
  .refine(esRutValido, { message: "RUT inválido (dígito verificador)" })
  .transform(canonicalizarRut);
