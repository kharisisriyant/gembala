import { validateEnv } from "./env"

const base = {
  DATABASE_URL: "postgres://u:p@localhost:5432/db",
  JWT_SIGNING_KEYS: `default:${"k".repeat(32)}`,
}

describe("validateEnv: email and link secrets", () => {
  it("refuses production mail from the shared resend.dev domain", () => {
    expect(() =>
      validateEnv({ ...base, NODE_ENV: "production", NOTIFICATION_LINK_SECRET: "s".repeat(32), RESEND_API_KEY: "re_x", RESEND_FROM_EMAIL: "onboarding@resend.dev" }),
    ).toThrow("verified in Resend")
  })

  it("accepts a real sending domain in production", () => {
    expect(() =>
      validateEnv({ ...base, NODE_ENV: "production", NOTIFICATION_LINK_SECRET: "s".repeat(32), RESEND_API_KEY: "re_x", RESEND_FROM_EMAIL: "noreply@gembala.dev" }),
    ).not.toThrow()
  })

  it("still allows the shared domain in development and when mail is console-only", () => {
    expect(() => validateEnv({ ...base, NODE_ENV: "development", RESEND_API_KEY: "re_x", RESEND_FROM_EMAIL: "onboarding@resend.dev" })).not.toThrow()
    expect(() => validateEnv({ ...base, NODE_ENV: "production", NOTIFICATION_LINK_SECRET: "s".repeat(32) })).not.toThrow()
  })

  it("requires a link secret in production and defaults one elsewhere", () => {
    expect(() => validateEnv({ ...base, NODE_ENV: "production" })).toThrow("NOTIFICATION_LINK_SECRET")
    expect(validateEnv({ ...base, NODE_ENV: "development" }).NOTIFICATION_LINK_SECRET).toBeTruthy()
  })

  it("requires Redis when workers are on", () => {
    expect(() => validateEnv({ ...base, NOTIFICATIONS_WORKERS: "true" })).toThrow("REDIS_URL")
  })
})

describe("validateEnv: AI keys encryption key", () => {
  it("treats an empty value (unset in docker compose) as unset", () => {
    expect(validateEnv({ ...base, AI_KEYS_ENCRYPTION_KEY: "" }).AI_KEYS_ENCRYPTION_KEY).toBeUndefined()
  })

  it("rejects a key shorter than 32 characters", () => {
    expect(() => validateEnv({ ...base, AI_KEYS_ENCRYPTION_KEY: "short-key!" })).toThrow()
  })

  it("accepts a 32-character key", () => {
    expect(validateEnv({ ...base, AI_KEYS_ENCRYPTION_KEY: "k".repeat(32) }).AI_KEYS_ENCRYPTION_KEY).toBe("k".repeat(32))
  })
})

describe("validateEnv: empty values", () => {
  it("treats every empty optional value as unset, so an unconfigured feature does not stop the API", () => {
    const env = validateEnv({ ...base, TELEGRAM_BOT_TOKEN: "", TELEGRAM_WEBHOOK_URL: "", RESEND_API_KEY: "", GOOGLE_CLIENT_ID: "", RESEND_FROM_EMAIL: "" })
    expect(env.TELEGRAM_WEBHOOK_URL).toBeUndefined()
    expect(env.RESEND_API_KEY).toBeUndefined()
    expect(env.RESEND_FROM_EMAIL).toBe("onboarding@resend.dev")
  })

  it("still rejects an empty required value", () => {
    expect(() => validateEnv({ ...base, DATABASE_URL: "" })).toThrow()
  })
})
