import { Inject, Injectable, Logger } from "@nestjs/common"
import { SecretBox } from "../common/secret-box"
import { costFor } from "./llm-cost"
import { LlmRepository, type FallbackLink, type UsageRecord } from "./llm.repository"
import { AI_SECRET_BOX, CHAT_ADAPTER, ProviderError, type ChatAdapter, type ChatRequest, type LlmFeature, type LlmResult } from "./llm.types"

type Attempt =
  | { ok: true; message: Extract<LlmResult, { ok: true }>["message"]; usage: { inputTokens: number | null; outputTokens: number | null; costUsd: number | null } }
  | { ok: false; error: string; httpStatus: number | null }

// The one way the API talks to a model. Walks the fallback list until a model
// answers, and records every attempt (success or failure) for cost reporting.
@Injectable()
export class LlmGateway {
  private readonly logger = new Logger("LlmGateway")

  constructor(
    private readonly repo: LlmRepository,
    @Inject(CHAT_ADAPTER) private readonly adapter: ChatAdapter,
    @Inject(AI_SECRET_BOX) private readonly secretBox: SecretBox | null,
  ) {}

  async complete(request: ChatRequest, ctx: { orgId: string; userId: string; feature: LlmFeature }): Promise<LlmResult> {
    // Every org uses the default profile until paid/free tiers assign their own.
    const chain = this.secretBox ? await this.repo.fallbackChain() : []
    if (chain.length === 0) return { ok: false, reason: "not_configured" }

    for (const link of chain) {
      const started = Date.now()
      const attempt = await this.attempt(link, request)
      const latencyMs = Date.now() - started
      const base = {
        orgId: ctx.orgId,
        userId: ctx.userId,
        feature: ctx.feature,
        providerName: link.providerName,
        modelId: link.modelId,
        aiModelId: link.aiModelId,
        latencyMs,
      }
      if (attempt.ok) {
        const cost = costFor(attempt.usage, { input: link.inputPrice, output: link.outputPrice })
        await this.record({
          ...base,
          status: "ok",
          inputTokens: attempt.usage.inputTokens,
          outputTokens: attempt.usage.outputTokens,
          costUsd: cost.costUsd,
          costSource: cost.source,
        })
        return { ok: true, message: attempt.message }
      }
      this.logger.warn(`LLM attempt failed: ${link.providerName}/${link.modelId} ${attempt.httpStatus ?? "-"} ${attempt.error}`)
      await this.record({ ...base, status: "error", error: attempt.error, httpStatus: attempt.httpStatus })
    }
    return { ok: false, reason: "all_failed" }
  }

  private async attempt(link: FallbackLink, request: ChatRequest): Promise<Attempt> {
    let apiKey: string
    try {
      apiKey = this.secretBox!.decrypt(link.apiKeyEnc)
    } catch {
      return { ok: false, error: "API key unreadable", httpStatus: null }
    }
    try {
      const { message, usage } = await this.adapter.chat({ name: link.providerName, baseUrl: link.baseUrl, apiKey }, link.modelId, request)
      return { ok: true, message, usage }
    } catch (err) {
      if (err instanceof ProviderError) return { ok: false, error: err.message, httpStatus: err.httpStatus }
      return { ok: false, error: "unexpected error", httpStatus: null }
    }
  }

  private async record(row: UsageRecord): Promise<void> {
    try {
      await this.repo.insertUsage(row)
    } catch (err) {
      // Usage is for reporting; it must never cost the user their reply.
      this.logger.error(`Failed to record AI usage: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
}
