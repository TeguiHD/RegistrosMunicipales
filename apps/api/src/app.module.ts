import { Module } from "@nestjs/common";
import { CustodiaModule } from "./modules/custodia/index.js";
import { SaludModule } from "./modules/salud/index.js";
import { IdentidadModule } from "./modules/identidad/index.js";

@Module({
  imports: [SaludModule, IdentidadModule, CustodiaModule],
})
export class AppModule {}
