import express, { type RequestHandler } from "express";

const jsonBodyParser = express.json();

/**
 * Better Auth consume el stream HTTP original mediante `toNodeHandler`.
 * Las demás rutas reciben el parser JSON habitual de Express.
 */
export const selectiveJsonBodyParser: RequestHandler = (req, res, next) => {
  const esRutaBetterAuth =
    req.path === "/api/auth" || req.path.startsWith("/api/auth/");

  if (esRutaBetterAuth) {
    next();
    return;
  }

  jsonBodyParser(req, res, next);
};
