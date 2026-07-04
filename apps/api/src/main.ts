import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";

async function bootstrap(): Promise<void> {
  // Better Auth parsea su propio body (toNodeHandler); si algún otro módulo
  // llega a necesitar body JSON, montar body-parser selectivo excluyendo
  // /api/auth (SP-2) en vez de reactivar el global de Nest.
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  await app.listen(process.env["PORT"] ?? 3001);
}
void bootstrap();
