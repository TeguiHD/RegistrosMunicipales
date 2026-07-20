import { Module } from "@nestjs/common";
import { AutorizacionService } from "./autorizacion.service.js";
import { PermisoGuard } from "./permiso.guard.js";

@Module({
  providers: [AutorizacionService, PermisoGuard],
  exports: [AutorizacionService, PermisoGuard],
})
export class AutorizacionModule {}
