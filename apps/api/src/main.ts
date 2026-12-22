import "reflect-metadata"
import { NestFactory } from "@nestjs/core"
import { ConfigService } from "@nestjs/config"
import type { NestExpressApplication } from "@nestjs/platform-express"
import { AppModule } from "./app.module"
import { setupApp } from "./app.setup"

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true }) // webhook signatures need the raw body
  setupApp(app)
  await app.listen(app.get(ConfigService).getOrThrow<number>("PORT"))
}

void bootstrap()
