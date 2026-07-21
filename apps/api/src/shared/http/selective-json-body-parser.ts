import express, { type RequestHandler } from "express";

export const AUTH_BODY_LIMIT_BYTES = 64 * 1024;
const jsonBodyParser = express.json();
const betterAuthBodyParser = express.text({
  limit: AUTH_BODY_LIMIT_BYTES,
  type: () => true,
});

/**
 * Better Auth recibe texto para que `better-call` reconstruya el Request sin
 * alterar JSON/form-urlencoded, pero el consumo ocurre aquí con un límite
 * efectivo tanto para Content-Length como para Transfer-Encoding chunked.
 * Las demás rutas reciben el parser JSON habitual de Express (100 KiB).
 */
export const selectiveJsonBodyParser: RequestHandler = (req, res, next) => {
  const path = req.path.toLowerCase();
  const esRutaBetterAuth =
    path === "/api/auth" || path.startsWith("/api/auth/");

  if (esRutaBetterAuth) {
    betterAuthBodyParser(req, res, next);
    return;
  }

  jsonBodyParser(req, res, next);
};
