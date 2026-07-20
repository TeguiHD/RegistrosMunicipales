import {
  ForbiddenException,
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import {
  AutorizacionService,
  type RolNombre,
} from "./autorizacion.service.js";
import {
  PERMISO_KEY,
  type PermisoRequerido,
} from "./requiere-permiso.decorator.js";

@Injectable()
export class PermisoGuard implements CanActivate {
  constructor(
    @Inject(Reflector)
    private readonly reflector: Reflector,
    @Inject(AutorizacionService)
    private readonly autorizacion: AutorizacionService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const permiso = this.reflector.getAllAndOverride<
      PermisoRequerido | undefined
    >(PERMISO_KEY, [context.getHandler(), context.getClass()]);

    if (!permiso) {
      throw new ForbiddenException(
        "El endpoint protegido no declara un permiso",
      );
    }

    const request = context
      .switchToHttp()
      .getRequest<{ sesion?: { rol: string } }>();
    const rol = request.sesion?.rol;

    if (!rol) {
      throw new ForbiddenException("Sin rol en el contexto de sesión");
    }

    const autorizado = this.autorizacion.puede(rol as RolNombre, {
      [permiso.recurso]: [permiso.accion],
    });
    if (!autorizado) {
      throw new ForbiddenException(
        `El rol '${rol}' no tiene el permiso requerido`,
      );
    }

    return true;
  }
}
