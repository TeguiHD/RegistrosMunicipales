import { Controller, Inject, Post } from "@nestjs/common";
import { RequierePermiso } from "../autorizacion/index.js";
import { AuditoriaService } from "../auditoria/index.js";
import { SesionActual, type TipoSesionActual } from "../identidad/index.js";

@Controller("custodia")
export class CustodiaController {
  constructor(
    @Inject(AuditoriaService)
    private readonly auditoria: AuditoriaService,
  ) {}

  @Post("ping")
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
