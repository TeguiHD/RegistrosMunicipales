import { Module } from "@nestjs/common";
import { SaludModule } from "./modules/salud/index.js";

@Module({ imports: [SaludModule] })
export class AppModule {}
