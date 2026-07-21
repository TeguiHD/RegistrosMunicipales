import {
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { PUBLICO_KEY } from "../../shared/http/publico.decorator.js";
import { SesionGuard } from "../identidad/index.js";
import { PermisoGuard } from "./permiso.guard.js";
import { PERMISO_KEY } from "./requiere-permiso.decorator.js";

@Injectable()
export class ProteccionGlobalGuard implements CanActivate {
  constructor(
    @Inject(Reflector)
    private readonly reflector: Reflector,
    @Inject(SesionGuard)
    private readonly sesionGuard: SesionGuard,
    @Inject(PermisoGuard)
    private readonly permisoGuard: PermisoGuard,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const esPublico = this.reflector.getAllAndOverride<boolean>(PUBLICO_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const permisoExplicito = this.reflector.getAllAndOverride(PERMISO_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (esPublico === true && permisoExplicito === undefined) return true;

    const tieneSesion = await this.sesionGuard.canActivate(context);
    if (!tieneSesion) return false;

    return this.permisoGuard.canActivate(context);
  }
}
