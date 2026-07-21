import { Injectable, Module, type OnApplicationShutdown } from "@nestjs/common";
import { auth, closeAuthDatabase } from "@plataforma/auth";
import { IdentidadController } from "./identidad.controller.js";
import { SESSION_AUTH_API } from "./sesion-auth.token.js";
import { SesionGuard } from "./sesion.guard.js";

@Injectable()
class AuthDatabaseLifecycle implements OnApplicationShutdown {
  async onApplicationShutdown(): Promise<void> {
    await closeAuthDatabase();
  }
}

@Module({
  controllers: [IdentidadController],
  providers: [
    SesionGuard,
    AuthDatabaseLifecycle,
    {
      provide: SESSION_AUTH_API,
      useValue: auth.api,
    },
  ],
  exports: [SesionGuard, SESSION_AUTH_API],
})
export class IdentidadModule {}
