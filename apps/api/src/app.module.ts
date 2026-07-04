import { Module } from "@nestjs/common";
import { SaludModule } from "./modules/salud/index.js";
import { IdentidadModule } from "./modules/identidad/index.js";

@Module({ imports: [SaludModule, IdentidadModule] })
export class AppModule {}
