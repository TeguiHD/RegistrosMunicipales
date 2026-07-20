import { Module } from "@nestjs/common";
import { AutorizacionModule } from "../autorizacion/index.js";
import { AuditoriaModule } from "../auditoria/index.js";
import { IdentidadModule } from "../identidad/index.js";
import { CustodiaController } from "./custodia.controller.js";

@Module({
  imports: [IdentidadModule, AutorizacionModule, AuditoriaModule],
  controllers: [CustodiaController],
})
export class CustodiaModule {}
