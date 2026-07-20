import { Injectable } from "@nestjs/common";
import { roles } from "@plataforma/auth";

export type RolNombre = keyof typeof roles;
type Permiso = Record<string, string[]>;
interface AbacCtx { rol: RolNombre; departamentoId?: string; }

function esRolNombre(rol: string): rol is RolNombre {
  return Object.hasOwn(roles, rol);
}

@Injectable()
export class AutorizacionService {
  puede(rol: string, permiso: Permiso): boolean {
    // Better Auth serializa múltiples roles de una membresía separados por
    // coma. Se replica su semántica de unión: basta un rol conocido que
    // autorice; roles desconocidos o claves del prototipo se ignoran.
    return rol
      .split(",")
      .map((nombre) => nombre.trim())
      .filter(esRolNombre)
      .some((nombre) => roles[nombre].authorize(permiso).success);
  }

  dentroDeAlcance(ctx: AbacCtx, recurso: { departamentoId?: string }): boolean {
    if (ctx.rol !== "jefe_departamento") return true; // sin acotar por departamento
    return Boolean(ctx.departamentoId) && ctx.departamentoId === recurso.departamentoId;
  }
}
