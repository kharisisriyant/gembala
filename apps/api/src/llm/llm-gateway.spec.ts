import { SecretBox } from "../common/secret-box"
import { LlmGateway } from "./llm-gateway"
import { ProviderError, type ChatAdapter } from "./llm.types"

const box = new SecretBox("k".repeat(32))
const ctx = { orgId: "org-1", userId: "user-1", feature: "telegram" as const }
const request = { messages: [{ role: "user" as const, content: "Halo" }] }
const reply = { role: "assistant" as const, content: "Hi" }

function link(modelId: string, overrides: Record<string, unknown> = {}) {
  return {
    aiModelId: `id-${modelId}`,
    modelId,
    inputPrice: null,
    outputPrice: null,
    providerName: "router",
    baseUrl: "https://r.test/v1",
    apiKeyEnc: box.encrypt("sk-1"),
    ...overrides,
  }
}

describe("LlmGateway.complete", () => {
  let repo: { fallbackChain: jest.Mock; insertUsage: jest.Mock }
  let adapter: { chat: jest.Mock; listModels: jest.Mock }

  beforeEach(() => {
    repo = { fallbackChain: jest.fn(), insertUsage: jest.fn().mockResolvedValue(undefined) }
    adapter = { chat: jest.fn(), listModels: jest.fn() }
  })

  const gateway = (secretBox: SecretBox | null = box) => new LlmGateway(repo as any, adapter as unknown as ChatAdapter, secretBox)

  it("is not configured when the fallback list is empty", async () => {
    repo.fallbackChain.mockResolvedValue([])
    expect(await gateway().complete(request, ctx)).toEqual({ ok: false, reason: "not_configured" })
    expect(adapter.chat).not.toHaveBeenCalled()
  })

  it("is not configured without an encryption key", async () => {
    repo.fallbackChain.mockResolvedValue([link("m1")])
    expect(await gateway(null).complete(request, ctx)).toEqual({ ok: false, reason: "not_configured" })
    expect(adapter.chat).not.toHaveBeenCalled()
  })

  it("sends the decrypted key and model id to the adapter", async () => {
    repo.fallbackChain.mockResolvedValue([link("m1")])
    adapter.chat.mockResolvedValue({ message: reply, usage: { inputTokens: 1, outputTokens: 1, costUsd: 0.01 } })
    await gateway().complete(request, ctx)
    expect(adapter.chat).toHaveBeenCalledWith({ name: "router", baseUrl: "https://r.test/v1", apiKey: "sk-1" }, "m1", request)
  })

  it("falls back to the next model and records both attempts", async () => {
    repo.fallbackChain.mockResolvedValue([link("m1"), link("m2")])
    adapter.chat
      .mockRejectedValueOnce(new ProviderError("bad gateway", 502))
      .mockResolvedValueOnce({ message: reply, usage: { inputTokens: 9, outputTokens: 12, costUsd: 0.0021 } })

    expect(await gateway().complete(request, ctx)).toEqual({ ok: true, message: reply })
    expect(repo.insertUsage).toHaveBeenCalledTimes(2)
    expect(repo.insertUsage.mock.calls[0][0]).toMatchObject({ status: "error", httpStatus: 502, error: "bad gateway", modelId: "m1", aiModelId: "id-m1" })
    expect(repo.insertUsage.mock.calls[1][0]).toMatchObject({
      status: "ok", modelId: "m2", orgId: "org-1", userId: "user-1", feature: "telegram", providerName: "router",
      inputTokens: 9, outputTokens: 12, costUsd: 0.0021, costSource: "provider",
    })
    expect(typeof repo.insertUsage.mock.calls[1][0].latencyMs).toBe("number")
  })

  it("prices a call from the model's configured prices when the provider reports no cost", async () => {
    repo.fallbackChain.mockResolvedValue([link("m1", { inputPrice: 3, outputPrice: 15 })])
    adapter.chat.mockResolvedValue({ message: reply, usage: { inputTokens: 1000, outputTokens: 500, costUsd: null } })
    await gateway().complete(request, ctx)
    expect(repo.insertUsage.mock.calls[0][0]).toMatchObject({ costSource: "price" })
    expect(repo.insertUsage.mock.calls[0][0].costUsd).toBeCloseTo(0.0105, 10)
  })

  it("reports all_failed with one usage row per model when every attempt fails", async () => {
    repo.fallbackChain.mockResolvedValue([link("m1"), link("m2")])
    adapter.chat.mockRejectedValue(new ProviderError("rate limited", 429))
    expect(await gateway().complete(request, ctx)).toEqual({ ok: false, reason: "all_failed" })
    expect(repo.insertUsage).toHaveBeenCalledTimes(2)
  })

  it("records a non-provider exception as an error attempt and falls back", async () => {
    repo.fallbackChain.mockResolvedValue([link("m1"), link("m2")])
    adapter.chat.mockRejectedValueOnce(new Error("unexpected")).mockResolvedValueOnce({ message: reply, usage: { inputTokens: null, outputTokens: null, costUsd: null } })
    expect((await gateway().complete(request, ctx)).ok).toBe(true)
    expect(repo.insertUsage.mock.calls[0][0]).toMatchObject({ status: "error", httpStatus: null })
  })

  it("treats a key it cannot decrypt as a failed attempt and falls back", async () => {
    const foreign = new SecretBox("z".repeat(32)).encrypt("sk-other")
    repo.fallbackChain.mockResolvedValue([link("m1", { apiKeyEnc: foreign }), link("m2")])
    adapter.chat.mockResolvedValue({ message: reply, usage: { inputTokens: 1, outputTokens: 1, costUsd: 0 } })

    expect((await gateway().complete(request, ctx)).ok).toBe(true)
    expect(adapter.chat).toHaveBeenCalledTimes(1)
    expect(repo.insertUsage.mock.calls[0][0]).toMatchObject({ status: "error", error: "API key unreadable", httpStatus: null, modelId: "m1" })
  })

  it("still returns the reply when recording usage fails", async () => {
    repo.fallbackChain.mockResolvedValue([link("m1")])
    repo.insertUsage.mockRejectedValue(new Error("db down"))
    adapter.chat.mockResolvedValue({ message: reply, usage: { inputTokens: 1, outputTokens: 1, costUsd: 0 } })
    expect(await gateway().complete(request, ctx)).toEqual({ ok: true, message: reply })
  })
})
