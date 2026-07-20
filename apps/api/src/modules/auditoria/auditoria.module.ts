import { Module } from "@nestjs/common";
import { DbModule } from "../../shared/db/index.js";
import { AuditoriaRepository } from "./auditoria.repository.js";
import { AuditoriaService } from "./auditoria.service.js";

@Module({
  imports: [DbModule],
  providers: [AuditoriaRepository, AuditoriaService],
  exports: [AuditoriaService],
})
export class AuditoriaModule {}
