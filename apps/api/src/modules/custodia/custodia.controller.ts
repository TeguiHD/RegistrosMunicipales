import { Controller, Get, Inject, UseGuards } from "@nestjs/common";
import {
  PermisoGuard,
  RequierePermiso,
} from "../autorizacion/index.js";
import { AuditoriaService } from "../auditoria/index.js";
import {
  SesionActual,
  SesionGuard,
  type TipoSesionActual,
} from "../identidad/index.js";

@Controller("custodia")
@UseGuards(SesionGuard, PermisoGuard)
export class CustodiaController {
  constructor(
    @Inject(AuditoriaService)
    private readonly auditoria: AuditoriaService,
  ) {}

  @Get("ping")
  @RequierePermiso("custodia", "leer")
  async ping(
    @SesionActual() sesion: TipoSesionActual,
  ): Promise<{ tenantId: string; rol: string }> {
    await this.auditoria.registrar({
      tenantId: sesion.tenantId,
      actorId: sesion.userId,
      accion: "ping",
      recurso: "custodia",
    });

    return {
      tenantId: sesion.tenantId,
      rol: sesion.rol,
    };
  }
}
