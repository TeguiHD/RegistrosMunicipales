import { Injectable } from "@nestjs/common";
import { roles } from "@plataforma/auth";

export type RolNombre = keyof typeof roles;
type Permiso = Record<string, string[]>;
interface AbacCtx {
  rol: string;
  departamentoId?: string;
}

function esRolNombre(rol: string): rol is RolNombre {
  return Object.hasOwn(roles, rol);
}

function rolesConocidos(rol: string): RolNombre[] {
  const nombres = rol.split(",").map((nombre) => nombre.trim());
  return nombres.every(esRolNombre) ? nombres : [];
}

@Injectable()
export class AutorizacionService {
  puede(rol: string, permiso: Permiso): boolean {
    // Better Auth serializa múltiples roles de una membresía separados por
    // coma. Se replica la unión sólo si TODOS son roles estáticos conocidos:
    // una membresía corrupta o manipulada falla cerrada como unidad.
    return rolesConocidos(rol).some(
      (nombre) => roles[nombre].authorize(permiso).success,
    );
  }

  dentroDeAlcance(
    ctx: AbacCtx,
    permiso: Permiso,
    recurso: { departamentoId?: string },
  ): boolean {
    // Permiso y alcance deben provenir del MISMO rol. De otro modo una
    // membresía "jefe_departamento,consulta" podría tomar "actualizar" del
    // jefe y usar el alcance global del rol de sólo lectura.
    return rolesConocidos(ctx.rol).some((nombre) => {
      if (!roles[nombre].authorize(permiso).success) return false;
      return (
        nombre !== "jefe_departamento" ||
        (Boolean(ctx.departamentoId) &&
          ctx.departamentoId === recurso.departamentoId)
      );
    });
  }
}
