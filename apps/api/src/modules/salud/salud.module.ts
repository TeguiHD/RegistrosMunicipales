import { Module } from "@nestjs/common";
import { DbModule } from "../../shared/db/index.js";
import { SaludController } from "./salud.controller.js";

@Module({
  imports: [DbModule],
  controllers: [SaludController],
})
export class SaludModule {}
