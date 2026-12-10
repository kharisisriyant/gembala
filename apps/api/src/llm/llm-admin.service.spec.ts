import { BadRequestException, ConflictException, NotFoundException, ServiceUnavailableException } from "@nestjs/common"
import { aiProviderUpdateSchema } from "@gembala/shared"
import { SecretBox } from "../common/secret-box"
import { LlmAdminService } from "./llm-admin.service"
import { ProviderError } from "./llm.types"

const box = new SecretBox("k".repeat(32))
const ID_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
const ID_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
const created = new Date("2026-12-10T00:00:00Z")

function providerRow(overrides: Record<string, unknown> = {}) {
  return { id: "p1", name: "router", baseUrl: "https://r.test/v1", apiKeyEnc: box.encrypt("sk-1"), apiKeyLast4: "sk-1", enabled: true, createdAt: created, updatedAt: created, ...overrides }
}

function modelRow(id: string, overrides: Record<string, unknown> = {}) {
  return { id, providerId: "p1", providerName: "router", modelId: `m-${id}`, label: null, inputPricePerMtok: null, outputPricePerMtok: null, enabled: true, fallbackPosition: null, ...overrides }
}

const uniqueViolation = Object.assign(new Error("duplicate key"), { code: "23505" })

describe("LlmAdminService", () => {
  let repo: Record<string, jest.Mock>
  let adapter: { chat: jest.Mock; listModels: jest.Mock }
  let tx: object
  let db: { transaction: jest.Mock }

  beforeEach(() => {
    repo = {
      listProviders: jest.fn(), findProvider: jest.fn(), insertProvider: jest.fn(), updateProvider: jest.fn(), deleteProvider: jest.fn(),
      listModels: jest.fn(), findModel: jest.fn(), insertModel: jest.fn(), updateModel: jest.fn(), deleteModel: jest.fn(),
      defaultProfile: jest.fn().mockResolvedValue({ id: "prof", name: "Default" }), replaceFallback: jest.fn(),
    }
    adapter = { chat: jest.fn(), listModels: jest.fn() }
    tx = {}
    db = { transaction: jest.fn((fn) => fn(tx)) }
  })

  const service = (secretBox: SecretBox | null = box) => new LlmAdminService(repo as any, adapter as any, secretBox, db as any)

  describe("createProvider", () => {
    it("encrypts the key, keeps its last four characters and trims the base URL's trailing slash", async () => {
      repo.insertProvider.mockImplementation(async (values) => providerRow(values))
      const result = await service().createProvider({ name: "router", baseUrl: "https://r.test/v1/", apiKey: "sk-abcd3f2a" })

      const values = repo.insertProvider.mock.calls[0][0]
      expect(box.decrypt(values.apiKeyEnc)).toBe("sk-abcd3f2a")
      expect(values).toMatchObject({ apiKeyLast4: "3f2a", baseUrl: "https://r.test/v1" })
      expect(result).toEqual({ id: "p1", name: "router", baseUrl: "https://r.test/v1", apiKeyLast4: "3f2a", enabled: true, createdAt: created.toISOString() })
      expect(JSON.stringify(result)).not.toContain("sk-abcd3f2a")
    })

    it("refuses to store a key without an encryption key", async () => {
      await expect(service(null).createProvider({ name: "r", baseUrl: "https://r.test/v1", apiKey: "sk-1" })).rejects.toThrow(
        new ServiceUnavailableException("AI_KEYS_ENCRYPTION_KEY is not set"),
      )
      expect(repo.insertProvider).not.toHaveBeenCalled()
    })

    it("reports a duplicate name as a conflict", async () => {
      repo.insertProvider.mockRejectedValue(uniqueViolation)
      await expect(service().createProvider({ name: "r", baseUrl: "https://r.test/v1", apiKey: "sk-1" })).rejects.toThrow(ConflictException)
    })
  })

  describe("updateProvider", () => {
    it("keeps the stored key when no new key is given", async () => {
      repo.updateProvider.mockResolvedValue(providerRow({ enabled: false }))
      await service().updateProvider("p1", { enabled: false })
      expect(repo.updateProvider.mock.calls[0][1]).not.toHaveProperty("apiKeyEnc")
      expect(repo.updateProvider.mock.calls[0][1]).not.toHaveProperty("apiKeyLast4")
    })

    it("replaces the key when a new one is given", async () => {
      repo.updateProvider.mockResolvedValue(providerRow())
      await service().updateProvider("p1", { apiKey: "sk-new-9999" })
      const patch = repo.updateProvider.mock.calls[0][1]
      expect(box.decrypt(patch.apiKeyEnc)).toBe("sk-new-9999")
      expect(patch.apiKeyLast4).toBe("9999")
    })

    it("requires a new key when the base URL changes, so the stored key never goes to a new host", async () => {
      repo.findProvider.mockResolvedValue(providerRow())
      await expect(service().updateProvider("p1", { baseUrl: "https://elsewhere.test/v1" })).rejects.toThrow(
        new BadRequestException("re-enter the API key when changing the base URL"),
      )
      expect(repo.updateProvider).not.toHaveBeenCalled()
    })

    it("accepts a base URL change together with a new key", async () => {
      repo.findProvider.mockResolvedValue(providerRow())
      repo.updateProvider.mockResolvedValue(providerRow({ baseUrl: "https://elsewhere.test/v1" }))
      await service().updateProvider("p1", { baseUrl: "https://elsewhere.test/v1/", apiKey: "sk-other-1234" })
      expect(repo.updateProvider.mock.calls[0][1]).toMatchObject({ baseUrl: "https://elsewhere.test/v1", apiKeyLast4: "1234" })
    })

    it("treats resending the same base URL (trailing slash aside) as no change", async () => {
      repo.findProvider.mockResolvedValue(providerRow())
      repo.updateProvider.mockResolvedValue(providerRow())
      await service().updateProvider("p1", { baseUrl: "https://r.test/v1/", name: "renamed" })
      expect(repo.updateProvider).toHaveBeenCalled()
    })

    it("rejects an empty key in the request body", () => {
      expect(aiProviderUpdateSchema.safeParse({ apiKey: "" }).success).toBe(false)
    })

    it("is not found for an unknown provider", async () => {
      repo.findProvider.mockResolvedValue(undefined)
      repo.updateProvider.mockResolvedValue(undefined)
      await expect(service().updateProvider("nope", { enabled: false })).rejects.toThrow(NotFoundException)
    })
  })

  it("deleteProvider is not found for an unknown provider", async () => {
    repo.deleteProvider.mockResolvedValue(false)
    await expect(service().deleteProvider("nope")).rejects.toThrow(NotFoundException)
  })

  describe("testProvider", () => {
    it("is ok when the provider lists its models", async () => {
      repo.findProvider.mockResolvedValue(providerRow())
      adapter.listModels.mockResolvedValue([])
      expect(await service().testProvider("p1")).toEqual({ ok: true, httpStatus: 200, error: null })
      expect(adapter.listModels).toHaveBeenCalledWith({ name: "router", baseUrl: "https://r.test/v1", apiKey: "sk-1" })
    })

    it("reports the provider's refusal", async () => {
      repo.findProvider.mockResolvedValue(providerRow())
      adapter.listModels.mockRejectedValue(new ProviderError("bad key", 401))
      expect(await service().testProvider("p1")).toEqual({ ok: false, httpStatus: 401, error: "bad key" })
    })

    it("reports a key it cannot decrypt", async () => {
      repo.findProvider.mockResolvedValue(providerRow({ apiKeyEnc: new SecretBox("z".repeat(32)).encrypt("x") }))
      expect(await service().testProvider("p1")).toEqual({ ok: false, httpStatus: null, error: "API key unreadable" })
    })

    it("is not found for an unknown provider", async () => {
      repo.findProvider.mockResolvedValue(undefined)
      await expect(service().testProvider("nope")).rejects.toThrow(NotFoundException)
    })
  })

  it("catalog surfaces a provider refusal as a bad gateway with its reason", async () => {
    repo.findProvider.mockResolvedValue(providerRow())
    adapter.listModels.mockRejectedValue(new ProviderError("bad key", 401))
    await expect(service().catalog("p1")).rejects.toThrow("bad key")
  })

  describe("models", () => {
    it("adds a model for an existing provider", async () => {
      repo.findProvider.mockResolvedValue(providerRow())
      repo.insertModel.mockResolvedValue({ id: ID_A })
      repo.findModel.mockResolvedValue(modelRow(ID_A, { inputPricePerMtok: 3 }))
      const result = await service().createModel({ providerId: "p1", modelId: "m", inputPricePerMtok: 3 })
      expect(result).toMatchObject({ id: ID_A, providerName: "router", inputPricePerMtok: 3 })
    })

    it("refuses a model for an unknown provider", async () => {
      repo.findProvider.mockResolvedValue(undefined)
      await expect(service().createModel({ providerId: "p9", modelId: "m" })).rejects.toThrow(NotFoundException)
    })

    it("reports a duplicate model id on the same provider as a conflict", async () => {
      repo.findProvider.mockResolvedValue(providerRow())
      repo.insertModel.mockRejectedValue(uniqueViolation)
      await expect(service().createModel({ providerId: "p1", modelId: "m" })).rejects.toThrow(ConflictException)
    })

    it("is not found when updating or deleting an unknown model", async () => {
      repo.updateModel.mockResolvedValue(undefined)
      repo.deleteModel.mockResolvedValue(false)
      await expect(service().updateModel("nope", { enabled: false })).rejects.toThrow(NotFoundException)
      await expect(service().deleteModel("nope")).rejects.toThrow(NotFoundException)
    })
  })

  describe("setFallback", () => {
    beforeEach(() => repo.listModels.mockResolvedValue([modelRow(ID_A), modelRow(ID_B), modelRow("cccccccc-cccc-4ccc-8ccc-cccccccccccc", { enabled: false })]))

    it("writes the order in one transaction and returns it", async () => {
      repo.listModels
        .mockResolvedValueOnce([modelRow(ID_A), modelRow(ID_B)])
        .mockResolvedValueOnce([modelRow(ID_A, { fallbackPosition: 1 }), modelRow(ID_B, { fallbackPosition: 0 })])
      const result = await service().setFallback([ID_B, ID_A])
      expect(repo.replaceFallback).toHaveBeenCalledWith("prof", [ID_B, ID_A], tx)
      expect(result.profileName).toBe("Default")
      expect(result.models.map((m) => m.id)).toEqual([ID_B, ID_A])
    })

    it("keeps a model that was disabled after joining the order, so the rest can still be reordered", async () => {
      repo.listModels.mockResolvedValue([modelRow(ID_A, { fallbackPosition: 0 }), modelRow(ID_B, { enabled: false, fallbackPosition: 1 })])
      await service().setFallback([ID_B, ID_A])
      expect(repo.replaceFallback).toHaveBeenCalledWith("prof", [ID_B, ID_A], tx)
    })

    it.each([
      ["a duplicate", [ID_A, ID_A]],
      ["an unknown model", [ID_A, "dddddddd-dddd-4ddd-8ddd-dddddddddddd"]],
      ["a disabled model", ["cccccccc-cccc-4ccc-8ccc-cccccccccccc"]],
    ])("rejects %s and leaves the order unchanged", async (_label, ids) => {
      await expect(service().setFallback(ids)).rejects.toThrow(BadRequestException)
      expect(repo.replaceFallback).not.toHaveBeenCalled()
    })
  })
})
