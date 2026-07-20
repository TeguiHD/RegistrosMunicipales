import { SetMetadata } from "@nestjs/common";

export const PERMISO_KEY = "permiso_requerido";

export interface PermisoRequerido {
  recurso: string;
  accion: string;
}

export const RequierePermiso = (recurso: string, accion: string) =>
  SetMetadata(
    PERMISO_KEY,
    { recurso, accion } satisfies PermisoRequerido,
  );
