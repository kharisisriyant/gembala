import type { ProviderUsage } from "./llm.types"

export type CostResult = { costUsd: number | null; source: "provider" | "price" | null }

// The provider's own figure wins; otherwise tokens × the model's per-1M prices.
export function costFor(usage: ProviderUsage, prices: { input: number | null; output: number | null }): CostResult {
  if (usage.costUsd !== null) return { costUsd: usage.costUsd, source: "provider" }
  if (prices.input === null || prices.output === null || usage.inputTokens === null || usage.outputTokens === null) {
    return { costUsd: null, source: null }
  }
  return { costUsd: (usage.inputTokens * prices.input + usage.outputTokens * prices.output) / 1_000_000, source: "price" }
}

// Catalog prices come per token, as a number or a numeric string.
export function perTokenToPerMtok(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN
  return Number.isFinite(n) && n >= 0 ? n * 1_000_000 : null
}
