// Módulo privado (NO se reexporta desde index.ts): helper compartido entre
// auth.ts y seed.ts para no duplicar la misma lógica de fallback en ambos.

// Fallback SOLO en development/test explícito. NODE_ENV ausente o desconocido
// también falla cerrado para no degradar un despliegue real por accidente.
function runtimeNodeEnv(): "development" | "test" | "production" {
  const nodeEnv = process.env.NODE_ENV;
  if (
    nodeEnv !== "development" &&
    nodeEnv !== "test" &&
    nodeEnv !== "production"
  ) {
    throw new Error(
      "NODE_ENV debe ser development, test o production explícitamente",
    );
  }
  return nodeEnv;
}

export function envODevFallback(nombre: string, valorDev: string): string {
  const nodeEnv = runtimeNodeEnv();
  const valor = process.env[nombre];
  if (valor?.trim()) return valor;
  if (nodeEnv === "development" || nodeEnv === "test") {
    return valorDev;
  }
  throw new Error(
    `${nombre} es obligatoria fuera de development/test explícito`,
  );
}

export function assertSecureAuthUrl(nombre: string, valor: string): string {
  const nodeEnv = runtimeNodeEnv();
  if (valor !== valor.trim()) {
    throw new Error(`${nombre} debe ser una URL canónica sin espacios`);
  }

  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    throw new Error(`${nombre} debe ser una URL válida`);
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error(`${nombre} debe usar http o https`);
  }
  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      `${nombre} debe ser sólo el origen, sin credenciales, path, query ni fragmento`,
    );
  }
  const esEntornoLocal = nodeEnv === "development" || nodeEnv === "test";
  if (!esEntornoLocal && url.protocol !== "https:") {
    throw new Error(
      `${nombre} debe usar https fuera de development/test explícito`,
    );
  }
  return valor;
}
