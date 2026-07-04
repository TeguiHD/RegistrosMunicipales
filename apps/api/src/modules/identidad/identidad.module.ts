import { Module } from "@nestjs/common";
import { IdentidadController } from "./identidad.controller.js";

@Module({ controllers: [IdentidadController] })
export class IdentidadModule {}
