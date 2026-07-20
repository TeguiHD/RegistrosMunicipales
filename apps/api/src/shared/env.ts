/**
 * Lee una variable de entorno con un valor local explícito.
 *
 * Los fallbacks existen sólo para desarrollo y pruebas. En producción una
 * variable ausente o vacía detiene el arranque para evitar conexiones o
 * secretos inseguros por accidente.
 */
export function envODevFallback(nombre: string, valorDev: string): string {
  const valor = process.env[nombre];
  if (valor !== undefined && valor !== "") return valor;

  if (process.env["NODE_ENV"] === "production") {
    throw new Error(`${nombre} es obligatoria en producción`);
  }

  return valorDev;
}
