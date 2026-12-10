import { sql } from "drizzle-orm"
import { boolean, index, integer, numeric, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core"
import { organizations, users } from "../auth/auth.schema"

// Platform-wide AI configuration, managed by platform admins (see the
// 2026-12-10 AI provider management design). Not scoped to an organization.

export const aiProviders = pgTable("ai_providers", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  // stored without a trailing slash
  baseUrl: text("base_url").notNull(),
  // AES-256-GCM under AI_KEYS_ENCRYPTION_KEY, see SecretBox
  apiKeyEnc: text("api_key_enc").notNull(),
  apiKeyLast4: text("api_key_last4").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

export const aiModels = pgTable(
  "ai_models",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => aiProviders.id, { onDelete: "cascade" }),
    // the id sent to the provider, e.g. "claude-sonnet-5"
    modelId: text("model_id").notNull(),
    label: text("label"),
    // USD per 1M tokens; used when the provider doesn't report usage.cost
    inputPricePerMtok: numeric("input_price_per_mtok", { precision: 12, scale: 6 }),
    outputPricePerMtok: numeric("output_price_per_mtok", { precision: 12, scale: 6 }),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("ai_models_provider_model_uq").on(t.providerId, t.modelId)],
)

// A named fallback list. Only "Default" exists for now; paid/free tiers later
// point organizations at other profiles.
export const aiProfiles = pgTable(
  "ai_profiles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull().unique(),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("ai_profiles_one_default_uq").on(t.isDefault).where(sql`${t.isDefault}`)],
)

export const aiProfileModels = pgTable(
  "ai_profile_models",
  {
    profileId: uuid("profile_id")
      .notNull()
      .references(() => aiProfiles.id, { onDelete: "cascade" }),
    modelId: uuid("model_id")
      .notNull()
      .references(() => aiModels.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.profileId, t.modelId] }),
    uniqueIndex("ai_profile_models_position_uq").on(t.profileId, t.position),
  ],
)

// One row per attempt, success or failure. Provider and model are snapshotted
// so rows survive their deletion. Never holds an API key.
export const aiUsage = pgTable(
  "ai_usage",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    feature: text("feature").notNull(),
    providerName: text("provider_name").notNull(),
    modelId: text("model_id").notNull(),
    aiModelId: uuid("ai_model_id").references(() => aiModels.id, { onDelete: "set null" }),
    status: text("status", { enum: ["ok", "error"] }).notNull(),
    error: text("error"),
    httpStatus: integer("http_status"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    costUsd: numeric("cost_usd", { precision: 14, scale: 8 }),
    costSource: text("cost_source", { enum: ["provider", "price"] }),
    latencyMs: integer("latency_ms").notNull(),
  },
  (t) => [index("ai_usage_org_created_idx").on(t.orgId, t.createdAt), index("ai_usage_created_idx").on(t.createdAt)],
)
