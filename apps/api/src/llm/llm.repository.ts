import { Injectable } from "@nestjs/common"
import { and, asc, eq, gte, lt, sql, type SQL } from "drizzle-orm"
import { InjectDb, type Db } from "../db/drizzle.module"
import { organizations, users } from "../auth/auth.schema"
import { aiModels, aiProfileModels, aiProfiles, aiProviders, aiUsage } from "./llm.schema"

export type FallbackLink = {
  aiModelId: string
  modelId: string
  inputPrice: number | null
  outputPrice: number | null
  providerName: string
  baseUrl: string
  apiKeyEnc: string
}

export type UsageRecord = Omit<typeof aiUsage.$inferInsert, "id" | "createdAt" | "costUsd"> & { costUsd?: number | null }

export type ProviderRow = typeof aiProviders.$inferSelect
export type ProviderValues = Pick<typeof aiProviders.$inferInsert, "name" | "baseUrl" | "apiKeyEnc" | "apiKeyLast4">
export type ProviderPatch = Partial<Pick<typeof aiProviders.$inferInsert, "name" | "baseUrl" | "apiKeyEnc" | "apiKeyLast4" | "enabled">>

export type ModelListRow = {
  id: string
  providerId: string
  providerName: string
  modelId: string
  label: string | null
  inputPricePerMtok: number | null
  outputPricePerMtok: number | null
  enabled: boolean
  fallbackPosition: number | null
}
export type ModelValues = { providerId: string; modelId: string; label?: string | null; inputPricePerMtok?: number | null; outputPricePerMtok?: number | null }
export type ModelPatch = { label?: string | null; inputPricePerMtok?: number | null; outputPricePerMtok?: number | null; enabled?: boolean }

// Raw aggregate row; numeric sums come back from Postgres as strings.
export type UsageAggregate = {
  key: string | null
  label: string | null
  calls: number
  errors: number
  inputTokens: number
  outputTokens: number
  costUsd: string
  unpricedCalls: number
  avgLatencyMs: string | null
}

const usageTotals = {
  calls: sql<number>`count(*) filter (where ${aiUsage.status} = 'ok')::int`,
  errors: sql<number>`count(*) filter (where ${aiUsage.status} = 'error')::int`,
  inputTokens: sql<number>`coalesce(sum(${aiUsage.inputTokens}), 0)::int`,
  outputTokens: sql<number>`coalesce(sum(${aiUsage.outputTokens}), 0)::int`,
  costUsd: sql<string>`coalesce(sum(${aiUsage.costUsd}), 0)`,
  unpricedCalls: sql<number>`count(*) filter (where ${aiUsage.status} = 'ok' and ${aiUsage.costUsd} is null)::int`,
  avgLatencyMs: sql<string | null>`avg(${aiUsage.latencyMs}) filter (where ${aiUsage.status} = 'ok')`,
}

const modelKey = sql<string>`${aiUsage.providerName} || '/' || ${aiUsage.modelId}`

const toNumber = (v: string | null) => (v === null ? null : Number(v))
const toNumeric = (v: number | null | undefined) => (v === undefined ? undefined : v === null ? null : String(v))

// Postgres unique_violation; drizzle may wrap the driver error in `cause`.
export function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null
  return e?.code === "23505" || e?.cause?.code === "23505"
}

@Injectable()
export class LlmRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  // The default profile's models in fallback order, skipping disabled models and providers.
  async fallbackChain(): Promise<FallbackLink[]> {
    const rows = await this.db
      .select({
        aiModelId: aiModels.id,
        modelId: aiModels.modelId,
        inputPrice: aiModels.inputPricePerMtok,
        outputPrice: aiModels.outputPricePerMtok,
        providerName: aiProviders.name,
        baseUrl: aiProviders.baseUrl,
        apiKeyEnc: aiProviders.apiKeyEnc,
      })
      .from(aiProfileModels)
      .innerJoin(aiProfiles, eq(aiProfiles.id, aiProfileModels.profileId))
      .innerJoin(aiModels, eq(aiModels.id, aiProfileModels.modelId))
      .innerJoin(aiProviders, eq(aiProviders.id, aiModels.providerId))
      .where(and(eq(aiProfiles.isDefault, true), eq(aiModels.enabled, true), eq(aiProviders.enabled, true)))
      .orderBy(asc(aiProfileModels.position))
    return rows.map((r) => ({ ...r, inputPrice: toNumber(r.inputPrice), outputPrice: toNumber(r.outputPrice) }))
  }

  async insertUsage(row: UsageRecord): Promise<void> {
    await this.db.insert(aiUsage).values({ ...row, costUsd: row.costUsd == null ? null : String(row.costUsd) })
  }

  listProviders(): Promise<ProviderRow[]> {
    return this.db.select().from(aiProviders).orderBy(asc(aiProviders.name))
  }

  async findProvider(id: string): Promise<ProviderRow | undefined> {
    const [row] = await this.db.select().from(aiProviders).where(eq(aiProviders.id, id))
    return row
  }

  async insertProvider(values: ProviderValues): Promise<ProviderRow> {
    const [row] = await this.db.insert(aiProviders).values(values).returning()
    return row
  }

  async updateProvider(id: string, patch: ProviderPatch): Promise<ProviderRow | undefined> {
    const [row] = await this.db.update(aiProviders).set({ ...patch, updatedAt: new Date() }).where(eq(aiProviders.id, id)).returning()
    return row
  }

  async deleteProvider(id: string): Promise<boolean> {
    const rows = await this.db.delete(aiProviders).where(eq(aiProviders.id, id)).returning({ id: aiProviders.id })
    return rows.length > 0
  }

  // Every model with its provider's name and its place in the default profile's fallback order.
  async listModels(): Promise<ModelListRow[]> {
    const rows = await this.db
      .select({
        id: aiModels.id,
        providerId: aiModels.providerId,
        providerName: aiProviders.name,
        modelId: aiModels.modelId,
        label: aiModels.label,
        inputPricePerMtok: aiModels.inputPricePerMtok,
        outputPricePerMtok: aiModels.outputPricePerMtok,
        enabled: aiModels.enabled,
        fallbackPosition: aiProfileModels.position,
      })
      .from(aiModels)
      .innerJoin(aiProviders, eq(aiProviders.id, aiModels.providerId))
      .leftJoin(
        aiProfileModels,
        and(
          eq(aiProfileModels.modelId, aiModels.id),
          eq(aiProfileModels.profileId, sql`(select ${aiProfiles.id} from ${aiProfiles} where ${aiProfiles.isDefault})`),
        ),
      )
      .orderBy(asc(aiProviders.name), asc(aiModels.modelId))
    return rows.map((r) => ({ ...r, inputPricePerMtok: toNumber(r.inputPricePerMtok), outputPricePerMtok: toNumber(r.outputPricePerMtok) }))
  }

  async findModel(id: string): Promise<ModelListRow | undefined> {
    return (await this.listModels()).find((m) => m.id === id)
  }

  async insertModel(values: ModelValues): Promise<{ id: string }> {
    const [row] = await this.db
      .insert(aiModels)
      .values({
        providerId: values.providerId,
        modelId: values.modelId,
        label: values.label ?? null,
        inputPricePerMtok: toNumeric(values.inputPricePerMtok) ?? null,
        outputPricePerMtok: toNumeric(values.outputPricePerMtok) ?? null,
      })
      .returning({ id: aiModels.id })
    return row
  }

  async updateModel(id: string, patch: ModelPatch): Promise<{ id: string } | undefined> {
    const [row] = await this.db
      .update(aiModels)
      .set({
        label: patch.label,
        enabled: patch.enabled,
        inputPricePerMtok: toNumeric(patch.inputPricePerMtok),
        outputPricePerMtok: toNumeric(patch.outputPricePerMtok),
        updatedAt: new Date(),
      })
      .where(eq(aiModels.id, id))
      .returning({ id: aiModels.id })
    return row
  }

  async deleteModel(id: string): Promise<boolean> {
    const rows = await this.db.delete(aiModels).where(eq(aiModels.id, id)).returning({ id: aiModels.id })
    return rows.length > 0
  }

  async defaultProfile(): Promise<{ id: string; name: string }> {
    const [row] = await this.db.select({ id: aiProfiles.id, name: aiProfiles.name }).from(aiProfiles).where(eq(aiProfiles.isDefault, true))
    return row
  }

  async replaceFallback(profileId: string, modelIds: string[], tx: Db = this.db): Promise<void> {
    await tx.delete(aiProfileModels).where(eq(aiProfileModels.profileId, profileId))
    if (modelIds.length === 0) return
    await tx.insert(aiProfileModels).values(modelIds.map((modelId, position) => ({ profileId, modelId, position })))
  }

  async findOrgName(orgId: string): Promise<string | undefined> {
    const [row] = await this.db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, orgId))
    return row?.name
  }

  usageByOrg(from: Date, until: Date): Promise<UsageAggregate[]> {
    return this.db
      .select({ key: aiUsage.orgId, label: organizations.name, ...usageTotals })
      .from(aiUsage)
      .innerJoin(organizations, eq(organizations.id, aiUsage.orgId))
      .where(this.inRange(from, until))
      .groupBy(aiUsage.orgId, organizations.name)
  }

  usageByModel(from: Date, until: Date): Promise<UsageAggregate[]> {
    return this.db
      .select({ key: modelKey, label: modelKey, ...usageTotals })
      .from(aiUsage)
      .where(this.inRange(from, until))
      .groupBy(aiUsage.providerName, aiUsage.modelId)
  }

  // key/label are null for usage by users who have since been deleted
  usageByUser(orgId: string, from: Date, until: Date): Promise<UsageAggregate[]> {
    return this.db
      .select({ key: aiUsage.userId, label: sql<string | null>`${users.name} || ' (' || ${users.email} || ')'`, ...usageTotals })
      .from(aiUsage)
      .leftJoin(users, eq(users.id, aiUsage.userId))
      .where(this.inRange(from, until, eq(aiUsage.orgId, orgId)))
      .groupBy(aiUsage.userId, users.name, users.email)
  }

  usageByModelForOrg(orgId: string, from: Date, until: Date): Promise<UsageAggregate[]> {
    return this.db
      .select({ key: modelKey, label: modelKey, ...usageTotals })
      .from(aiUsage)
      .where(this.inRange(from, until, eq(aiUsage.orgId, orgId)))
      .groupBy(aiUsage.providerName, aiUsage.modelId)
  }

  private inRange(from: Date, until: Date, extra?: SQL): SQL | undefined {
    return and(gte(aiUsage.createdAt, from), lt(aiUsage.createdAt, until), extra)
  }
}
