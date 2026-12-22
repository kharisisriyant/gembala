import { ConfigService } from "@nestjs/config"
import type { NestExpressApplication } from "@nestjs/platform-express"
import { setupSwagger } from "./swagger/setup-swagger"

// HTTP-level setup shared by main.ts and the e2e tests.
export function setupApp(app: NestExpressApplication): void {
  const config = app.get(ConfigService)

  // Behind a reverse proxy req.ip is the proxy's address unless Express is told
  // how many proxies to trust. Rate limits are keyed on req.ip.
  app.set("trust proxy", config.getOrThrow<number>("TRUST_PROXY_HOPS"))
  app.setGlobalPrefix("api")
  app.enableCors({ origin: config.getOrThrow<string>("WEB_ORIGIN"), credentials: true })
  app.enableShutdownHooks()
  setupSwagger(app)
}
