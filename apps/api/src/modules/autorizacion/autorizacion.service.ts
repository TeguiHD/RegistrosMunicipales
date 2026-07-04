import { Injectable } from "@nestjs/common";
import { roles } from "@plataforma/auth";

export type RolNombre = keyof typeof roles;
type Permiso = Record<string, string[]>;
interface AbacCtx { rol: RolNombre; departamentoId?: string; }

@Injectable()
export class AutorizacionService {
  puede(rol: RolNombre, permiso: Permiso): boolean {
    const r = roles[rol];
    if (!r) return false; // deny-by-default
    return r.authorize(permiso).success;
  }

  dentroDeAlcance(ctx: AbacCtx, recurso: { departamentoId?: string }): boolean {
    if (ctx.rol !== "jefe_departamento") return true; // sin acotar por departamento
    return Boolean(ctx.departamentoId) && ctx.departamentoId === recurso.departamentoId;
  }
}
