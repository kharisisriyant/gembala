import { Injectable } from "@nestjs/common"
import { and, asc, eq } from "drizzle-orm"
import { InjectDb, type Db } from "../db/drizzle.module"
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

const toNumber = (v: string | null) => (v === null ? null : Number(v))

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
}
