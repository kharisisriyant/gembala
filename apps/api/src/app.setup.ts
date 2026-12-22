import { ConfigService } from "@nestjs/config"
import type { NestExpressApplication } from "@nestjs/platform-express"
import type { NextFunction, Request, Response } from "express"
import { setupSwagger } from "./swagger/setup-swagger"

// HTTP-level setup shared by main.ts and the e2e tests.
export function setupApp(app: NestExpressApplication): void {
  const config = app.get(ConfigService)
  const production = config.getOrThrow<string>("NODE_ENV") === "production"

  // Behind a reverse proxy req.ip is the proxy's address unless Express is told
  // how many proxies to trust. Rate limits are keyed on req.ip.
  app.set("trust proxy", config.getOrThrow<number>("TRUST_PROXY_HOPS"))
  app.disable("x-powered-by")
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("X-Content-Type-Options", "nosniff")
    res.setHeader("X-Frame-Options", "DENY")
    res.setHeader("Referrer-Policy", "no-referrer")
    if (production) res.setHeader("Strict-Transport-Security", "max-age=31536000")
    next()
  })
  app.setGlobalPrefix("api")
  app.enableCors({ origin: config.getOrThrow<string>("WEB_ORIGIN"), credentials: true })
  app.enableShutdownHooks()
  // The document lists every route and rule, so it is not served publicly.
  if (!production) setupSwagger(app)
}
