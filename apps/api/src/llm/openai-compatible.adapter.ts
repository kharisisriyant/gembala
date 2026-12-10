import { Injectable } from "@nestjs/common"
import type { AiCatalogModel } from "@gembala/shared"
import { perTokenToPerMtok } from "./llm-cost"
import { ProviderError, type AssistantMessage, type ChatAdapter, type ChatRequest, type ProviderTarget, type ProviderUsage } from "./llm.types"

const TIMEOUT_MS = 30_000
const MAX_ERROR_LENGTH = 200

type CompletionBody = {
  choices?: { message?: AssistantMessage }[]
  usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number }
}

type ModelsBody = {
  data?: {
    id: string
    pricing?: { prompt?: unknown; completion?: unknown }
    input_cost_per_token?: unknown
    output_cost_per_token?: unknown
  }[]
}

// Any provider that speaks OpenAI Chat Completions (ariaseta, OpenRouter, OpenAI, ...).
@Injectable()
export class OpenAiCompatibleAdapter implements ChatAdapter {
  async chat(target: ProviderTarget, modelId: string, request: ChatRequest): Promise<{ message: AssistantMessage; usage: ProviderUsage }> {
    const body = await this.call<CompletionBody>(target, "/chat/completions", {
      method: "POST",
      body: JSON.stringify({ model: modelId, messages: request.messages, tools: request.tools }),
    })
    const message = body.choices?.[0]?.message
    if (!message) throw new ProviderError("empty response", 200)
    return {
      message,
      usage: {
        inputTokens: body.usage?.prompt_tokens ?? null,
        outputTokens: body.usage?.completion_tokens ?? null,
        costUsd: typeof body.usage?.cost === "number" ? body.usage.cost : null,
      },
    }
  }

  async listModels(target: ProviderTarget): Promise<AiCatalogModel[]> {
    const body = await this.call<ModelsBody>(target, "/models", { method: "GET" })
    return (body.data ?? []).map((m) => ({
      modelId: m.id,
      inputPricePerMtok: perTokenToPerMtok(m.pricing?.prompt ?? m.input_cost_per_token),
      outputPricePerMtok: perTokenToPerMtok(m.pricing?.completion ?? m.output_cost_per_token),
    }))
  }

  private async call<T>(target: ProviderTarget, path: string, init: RequestInit): Promise<T> {
    let res: Response
    try {
      res = await fetch(`${target.baseUrl}${path}`, {
        ...init,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${target.apiKey}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
    } catch (err) {
      throw new ProviderError(this.clean(err instanceof Error ? err.message : String(err), target.apiKey), null)
    }
    if (!res.ok) throw new ProviderError(this.clean(await res.text().catch(() => "") || res.statusText, target.apiKey), res.status)
    try {
      return (await res.json()) as T
    } catch {
      throw new ProviderError("invalid JSON response", res.status)
    }
  }

  // Never let the key escape into logs or usage rows, even if a provider echoes it.
  private clean(text: string, apiKey: string): string {
    return text.split(apiKey).join("[key]").replace(/\s+/g, " ").trim().slice(0, MAX_ERROR_LENGTH)
  }
}
