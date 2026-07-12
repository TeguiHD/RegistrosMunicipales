// Módulo privado (NO se reexporta desde index.ts): helper compartido entre
// auth.ts y seed.ts para no duplicar la misma lógica de fallback en ambos.

// Fallback SOLO fuera de producción: en prod la ausencia de la variable debe reventar
// el arranque (fail-fast), nunca degradar a un valor conocido/inseguro.
export function envODevFallback(nombre: string, valorDev: string): string {
  const valor = process.env[nombre];
  if (valor) return valor;
  if (process.env.NODE_ENV === "production") {
    throw new Error(`${nombre} es obligatoria en producción`);
  }
  return valorDev;
}
