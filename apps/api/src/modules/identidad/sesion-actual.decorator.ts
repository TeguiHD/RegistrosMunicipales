import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { SesionActual as TipoSesionActual } from "./tipos-sesion.js";

export const SesionActual = createParamDecorator(
  (_data: unknown, context: ExecutionContext): TipoSesionActual => {
    const request = context
      .switchToHttp()
      .getRequest<{ sesion: TipoSesionActual }>();
    return request.sesion;
  },
);
