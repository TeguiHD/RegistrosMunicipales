import { All, Controller, NotFoundException, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { toNodeHandler } from "better-auth/node";
import { auth } from "@plataforma/auth";
import { Publico } from "../../shared/http/publico.decorator.js";

const handler = toNodeHandler(auth);

export function isPublicSignUpBlocked(
  nodeEnv: string | undefined,
  method: string,
  rawPath: string,
): boolean {
  if (nodeEnv !== "production" || method.toUpperCase() !== "POST") {
    return false;
  }
  let path: string;
  try {
    path = decodeURIComponent(rawPath);
  } catch {
    path = rawPath;
  }
  return path.toLowerCase().split("/").includes("sign-up");
}

@Controller("api/auth")
@Publico()
export class IdentidadController {
  // Nest 11 corre sobre Express 5 (path-to-regexp v8): el wildcard "*"
  // suelto ya no es válido ahí (verificado: `express().all("*", ...)` lanza
  // "Missing parameter name at index 1: *"). Nest tiene un
  // LegacyRouteConverter interno que auto-convierte el caso "*" a "{*path}"
  // solo para el wildcard "all" exacto (por eso `@All("*")` también habría
  // funcionado aquí), pero se usa la sintaxis moderna y documentada
  // "*splat" directamente para no depender de ese shim de compatibilidad.
  // Verificado empíricamente que registra Y matchea subrutas como
  // /api/auth/sign-up/email.
  @All("*splat")
  async handle(@Req() req: Request, @Res() res: Response): Promise<void> {
    if (isPublicSignUpBlocked(process.env.NODE_ENV, req.method, req.path)) {
      // El seed/ops usa auth.api directamente; la superficie HTTP pública no
      // puede pre-reclamar correos administrativos en producción.
      throw new NotFoundException();
    }
    await handler(req, res);
  }
}
