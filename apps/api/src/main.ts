import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { assertApplicationDatabaseTargets } from "./shared/env.js";
import { selectiveJsonBodyParser } from "./shared/http/selective-json-body-parser.js";

async function bootstrap(): Promise<void> {
  // Se valida antes de importar AppModule: ese import inicializa Better Auth
  // y su pool owner, por lo que un cruce de instancias debe fallar primero.
  assertApplicationDatabaseTargets();
  const { AppModule } = await import("./app.module.js");
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.enableShutdownHooks();
  app.use(selectiveJsonBodyParser);
  await app.listen(process.env["PORT"] ?? 3001);
}
void bootstrap();
