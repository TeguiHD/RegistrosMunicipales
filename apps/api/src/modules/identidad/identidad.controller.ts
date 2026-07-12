import { All, Controller, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { toNodeHandler } from "better-auth/node";
import { auth } from "@plataforma/auth";

const handler = toNodeHandler(auth);

@Controller("api/auth")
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
    await handler(req, res);
  }
}
