import { Injectable } from "@nestjs/common";
import { roles } from "@plataforma/auth";

export type RolNombre = keyof typeof roles;
type Permiso = Record<string, string[]>;
interface AbacCtx { rol: RolNombre; departamentoId?: string; }

@Injectable()
export class AutorizacionService {
  puede(rol: RolNombre, permiso: Permiso): boolean {
    // Object.hasOwn: claves de la cadena de prototipos ("constructor", "__proto__")
    // NO son roles — deny-by-default también para strings hostiles de sesión (SP-2).
    if (!Object.hasOwn(roles, rol)) return false;
    const r = roles[rol];
    return r.authorize(permiso).success;
  }

  dentroDeAlcance(ctx: AbacCtx, recurso: { departamentoId?: string }): boolean {
    if (ctx.rol !== "jefe_departamento") return true; // sin acotar por departamento
    return Boolean(ctx.departamentoId) && ctx.departamentoId === recurso.departamentoId;
  }
}
