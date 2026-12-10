import type { AiCatalogModel } from "@gembala/shared"

// OpenAI Chat Completions shapes: the one wire format every supported provider speaks.

export type ToolCall = {
  id: string
  type: "function"
  function: { name: string; arguments: string }
}

export type AssistantMessage = { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }

export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | AssistantMessage
  | { role: "tool"; tool_call_id: string; content: string }

export type ToolDef = {
  type: "function"
  function: {
    name: string
    description: string
    parameters: { type: "object"; properties: Record<string, unknown>; required?: string[] }
  }
}

export type ChatRequest = { messages: ChatMessage[]; tools?: ToolDef[] }

export type LlmFeature = "telegram"

export type LlmResult =
  | { ok: true; message: AssistantMessage }
  | { ok: false; reason: "not_configured" | "all_failed" }

export type ProviderTarget = { name: string; baseUrl: string; apiKey: string }

export type ProviderUsage = { inputTokens: number | null; outputTokens: number | null; costUsd: number | null }

// A provider call that failed. The message is short and never contains the API key.
export class ProviderError extends Error {
  constructor(
    message: string,
    readonly httpStatus: number | null,
  ) {
    super(message)
  }
}

// The seam between the gateway and a provider's wire protocol.
export interface ChatAdapter {
  chat(target: ProviderTarget, modelId: string, request: ChatRequest): Promise<{ message: AssistantMessage; usage: ProviderUsage }>
  listModels(target: ProviderTarget): Promise<AiCatalogModel[]>
}

export const CHAT_ADAPTER = Symbol("CHAT_ADAPTER")
// SecretBox for provider API keys, or null when AI_KEYS_ENCRYPTION_KEY is unset.
export const AI_SECRET_BOX = Symbol("AI_SECRET_BOX")
