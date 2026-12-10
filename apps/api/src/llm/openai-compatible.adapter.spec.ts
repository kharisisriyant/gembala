import { OpenAiCompatibleAdapter } from "./openai-compatible.adapter"
import { ProviderError } from "./llm.types"

const target = { name: "router", baseUrl: "https://r.test/v1", apiKey: "sk-1" }
const request = { messages: [{ role: "user" as const, content: "Halo" }] }

function respond(status: number, body: unknown) {
  return Promise.resolve(new Response(typeof body === "string" ? body : JSON.stringify(body), { status }))
}

describe("OpenAiCompatibleAdapter", () => {
  const adapter = new OpenAiCompatibleAdapter()
  let fetchMock: jest.SpyInstance

  beforeEach(() => {
    fetchMock = jest.spyOn(global, "fetch")
  })
  afterEach(() => fetchMock.mockRestore())

  it("posts the request to {baseUrl}/chat/completions with the key as a bearer token", async () => {
    fetchMock.mockReturnValue(respond(200, { choices: [{ message: { role: "assistant", content: "Hi" } }] }))
    await adapter.chat(target, "claude-sonnet-5", { ...request, tools: [] })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("https://r.test/v1/chat/completions")
    expect(init.headers.Authorization).toBe("Bearer sk-1")
    expect(JSON.parse(init.body)).toEqual({ model: "claude-sonnet-5", messages: request.messages, tools: [] })
  })

  it("returns the assistant message and the reported usage", async () => {
    fetchMock.mockReturnValue(respond(200, {
      choices: [{ message: { role: "assistant", content: "Hi" } }],
      usage: { prompt_tokens: 9, completion_tokens: 12, cost: 0.0000315 },
    }))
    const result = await adapter.chat(target, "m", request)
    expect(result.message.content).toBe("Hi")
    expect(result.usage).toEqual({ inputTokens: 9, outputTokens: 12, costUsd: 0.0000315 })
  })

  it("reports null usage fields the provider leaves out", async () => {
    fetchMock.mockReturnValue(respond(200, { choices: [{ message: { role: "assistant", content: "Hi" } }] }))
    expect((await adapter.chat(target, "m", request)).usage).toEqual({ inputTokens: null, outputTokens: null, costUsd: null })
  })

  it("throws a short ProviderError without the key on a non-2xx response", async () => {
    fetchMock.mockReturnValue(respond(500, `boom sk-1 ${"x".repeat(500)}`))
    const error = await adapter.chat(target, "m", request).catch((e) => e)
    expect(error).toBeInstanceOf(ProviderError)
    expect(error.httpStatus).toBe(500)
    expect(error.message.length).toBeLessThanOrEqual(200)
    expect(error.message).not.toContain("sk-1")
  })

  it("throws when a 2xx body has no message", async () => {
    fetchMock.mockReturnValue(respond(200, { choices: [] }))
    await expect(adapter.chat(target, "m", request)).rejects.toEqual(new ProviderError("empty response", 200))
  })

  it("turns a network failure into a ProviderError without an HTTP status", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"))
    const error = await adapter.chat(target, "m", request).catch((e) => e)
    expect(error).toBeInstanceOf(ProviderError)
    expect(error.httpStatus).toBeNull()
  })

  it("lists models from GET {baseUrl}/models with per-1M prices", async () => {
    fetchMock.mockReturnValue(respond(200, { data: [
      { id: "a", pricing: { prompt: "0.000003", completion: "0.000015" } },
      { id: "b" },
    ] }))
    const models = await adapter.listModels(target)
    expect(fetchMock.mock.calls[0][0]).toBe("https://r.test/v1/models")
    expect(models[0].modelId).toBe("a")
    expect(models[0].inputPricePerMtok).toBeCloseTo(3, 10)
    expect(models[0].outputPricePerMtok).toBeCloseTo(15, 10)
    expect(models[1]).toEqual({ modelId: "b", inputPricePerMtok: null, outputPricePerMtok: null })
  })

  it("reads LiteLLM-style per-token cost fields", async () => {
    fetchMock.mockReturnValue(respond(200, { data: [{ id: "c", input_cost_per_token: 0.00000025, output_cost_per_token: 0.000002 }] }))
    const [model] = await adapter.listModels(target)
    expect(model.inputPricePerMtok).toBeCloseTo(0.25, 10)
    expect(model.outputPricePerMtok).toBeCloseTo(2, 10)
  })

  it("throws a ProviderError when listing models is refused", async () => {
    fetchMock.mockReturnValue(respond(401, "invalid key"))
    await expect(adapter.listModels(target)).rejects.toMatchObject({ httpStatus: 401 })
  })
})
