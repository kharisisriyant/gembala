import { z } from "zod"

export const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  PLATFORM_ADMIN_EMAILS: z.string().default(""),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  JWT_SIGNING_KEYS: z.string().min(1),
  JWT_ACTIVE_KID: z.string().min(1).default("default"),
  JWT_ISSUER: z.string().min(1).default("gembala-api"),
  JWT_AUDIENCE: z.string().min(1).default("gembala-web"),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  JWT_REFRESH_TTL_SECONDS: z.coerce.number().int().positive().default(2592000),
  AUTH_REFRESH_RATE_LIMIT: z.coerce.number().int().positive().default(30),
  AUTH_LOGIN_RATE_LIMIT: z.coerce.number().int().positive().default(5),
  AUTH_PASSWORD_RATE_LIMIT: z.coerce.number().int().positive().default(5),
  PORT: z.coerce.number().default(3000),
  // How many reverse proxies sit in front of the API. 0 = reached directly. Too high lets clients forge their IP.
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
  WEB_ORIGIN: z.string().url().default("http://localhost:5173"),
  RESEND_API_KEY: z.string().startsWith("re_").optional(),
  RESEND_FROM_EMAIL: z.string().email().default("onboarding@resend.dev"),
  RESEND_FROM_NAME: z.string().min(1).default("Gembala"),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_BOT_USERNAME: z.string().optional(),
  TELEGRAM_WEBHOOK_SECRET: z.string().optional(),
  TELEGRAM_WEBHOOK_URL: z.string().url().optional(),
  API_PUBLIC_URL: z.string().url().default("http://localhost:3000/api"),
  RESEND_WEBHOOK_SECRET: z.string().optional(),
  NOTIFICATION_LINK_SECRET: z.string().min(32).optional(),
  REDIS_URL: z.string().url().optional(),
  NOTIFICATIONS_WORKERS: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  // Encrypts AI provider API keys at rest.
  AI_KEYS_ENCRYPTION_KEY: z.string().min(32).optional(),
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
  GOOGLE_TOKEN_ENCRYPTION_KEY: z.string().min(32).optional(),
})

export type Env = z.infer<typeof envSchema>

export function validateEnv(raw: Record<string, unknown>): Env {
  // docker compose passes unset vars as "", so treat an empty value as unset everywhere.
  const config = Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== ""))
  // Keep local deployments running through one configuration migration; new
  // deployments must use JWT_SIGNING_KEYS so keys can be rotated with `kid`.
  const legacySecret = typeof config.JWT_SECRET === "string" ? config.JWT_SECRET : undefined
  const parsed = envSchema.parse({ ...config, JWT_SIGNING_KEYS: config.JWT_SIGNING_KEYS ?? (legacySecret ? `default:${legacySecret}` : undefined) })
  const keys = new Map(parsed.JWT_SIGNING_KEYS.split(",").map((entry) => {
    const separator = entry.indexOf(":")
    return [entry.slice(0, separator).trim(), entry.slice(separator + 1).trim()]
  }))
  if (!keys.get(parsed.JWT_ACTIVE_KID) || [...keys.values()].some((secret) => secret.length < 32)) {
    throw new Error("JWT_SIGNING_KEYS must contain the active key and each secret must be at least 32 characters")
  }
  // Resend's shared onboarding domain can't be authenticated for our brand (SPF/DKIM/DMARC), so mail
  // from it lands in spam or is rejected. Production must send from a domain verified in Resend.
  if (parsed.NODE_ENV === "production" && parsed.RESEND_API_KEY && parsed.RESEND_FROM_EMAIL.toLowerCase().endsWith("@resend.dev")) {
    throw new Error("RESEND_FROM_EMAIL must use a domain verified in Resend in production (not @resend.dev)")
  }
  if (!parsed.NOTIFICATION_LINK_SECRET) {
    if (parsed.NODE_ENV === "production") throw new Error("NOTIFICATION_LINK_SECRET (32+ chars) is required in production")
    // Dev/test convenience only; signed links made with this are forgeable.
    parsed.NOTIFICATION_LINK_SECRET = "dev-only-notification-link-secret-change-me"
  }
  if (parsed.NOTIFICATIONS_WORKERS && !parsed.REDIS_URL) {
    throw new Error("NOTIFICATIONS_WORKERS=true requires REDIS_URL")
  }
  const google = [parsed.GOOGLE_CLIENT_ID, parsed.GOOGLE_CLIENT_SECRET, parsed.GOOGLE_TOKEN_ENCRYPTION_KEY].filter(Boolean).length
  if (google !== 0 && google !== 3) {
    throw new Error("GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_TOKEN_ENCRYPTION_KEY must be set together")
  }
  return parsed
}
