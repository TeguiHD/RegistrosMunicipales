import { Module } from "@nestjs/common";
import { auth } from "@plataforma/auth";
import { IdentidadController } from "./identidad.controller.js";
import { SESSION_AUTH_API } from "./sesion-auth.token.js";
import { SesionGuard } from "./sesion.guard.js";

@Module({
  controllers: [IdentidadController],
  providers: [
    SesionGuard,
    {
      provide: SESSION_AUTH_API,
      useValue: auth.api,
    },
  ],
  exports: [SesionGuard, SESSION_AUTH_API],
})
export class IdentidadModule {}
