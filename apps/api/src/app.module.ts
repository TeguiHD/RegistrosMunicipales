import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import {
  AutorizacionModule,
  ProteccionGlobalGuard,
} from "./modules/autorizacion/index.js";
import { CustodiaModule } from "./modules/custodia/index.js";
import { SaludModule } from "./modules/salud/index.js";
import { IdentidadModule } from "./modules/identidad/index.js";

@Module({
  imports: [SaludModule, IdentidadModule, AutorizacionModule, CustodiaModule],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ProteccionGlobalGuard,
    },
  ],
})
export class AppModule {}
