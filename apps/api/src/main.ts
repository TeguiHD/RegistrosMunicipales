import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { selectiveJsonBodyParser } from "./shared/http/selective-json-body-parser.js";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.use(selectiveJsonBodyParser);
  await app.listen(process.env["PORT"] ?? 3001);
}
void bootstrap();
