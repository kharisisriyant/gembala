import { BadGatewayException, BadRequestException, ConflictException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common"
import type {
  AiCatalogResponse,
  AiFallbackResponse,
  AiModelCreateInput,
  AiModelResponse,
  AiModelUpdateInput,
  AiProviderCreateInput,
  AiProviderResponse,
  AiProviderTestResponse,
  AiProviderUpdateInput,
} from "@gembala/shared"
import { SecretBox } from "../common/secret-box"
import { InjectDb, type Db } from "../db/drizzle.module"
import { isUniqueViolation, LlmRepository, type ProviderPatch, type ProviderRow } from "./llm.repository"
import { AI_SECRET_BOX, CHAT_ADAPTER, ProviderError, type ChatAdapter, type ProviderTarget } from "./llm.types"

// Platform-wide AI configuration: providers (with encrypted keys), models and
// the default profile's fallback order.
@Injectable()
export class LlmAdminService {
  constructor(
    private readonly repo: LlmRepository,
    @Inject(CHAT_ADAPTER) private readonly adapter: ChatAdapter,
    @Inject(AI_SECRET_BOX) private readonly secretBox: SecretBox | null,
    @InjectDb() private readonly db: Db,
  ) {}

  async listProviders(): Promise<AiProviderResponse[]> {
    return (await this.repo.listProviders()).map(toProviderResponse)
  }

  async createProvider(input: AiProviderCreateInput): Promise<AiProviderResponse> {
    const row = await this.unique("a provider with this name already exists", () =>
      this.repo.insertProvider({ name: input.name, baseUrl: trimSlash(input.baseUrl), ...this.sealKey(input.apiKey) }),
    )
    return toProviderResponse(row)
  }

  async updateProvider(id: string, input: AiProviderUpdateInput): Promise<AiProviderResponse> {
    const patch: ProviderPatch = { name: input.name, enabled: input.enabled }
    if (input.baseUrl !== undefined) {
      const current = await this.repo.findProvider(id)
      if (!current) throw new NotFoundException("provider not found")
      patch.baseUrl = trimSlash(input.baseUrl)
      // The stored key must never be sent to a host it wasn't entered for.
      if (patch.baseUrl !== current.baseUrl && input.apiKey === undefined) {
        throw new BadRequestException("re-enter the API key when changing the base URL")
      }
    }
    if (input.apiKey !== undefined) Object.assign(patch, this.sealKey(input.apiKey))
    const row = await this.unique("a provider with this name already exists", () => this.repo.updateProvider(id, patch))
    if (!row) throw new NotFoundException("provider not found")
    return toProviderResponse(row)
  }

  async deleteProvider(id: string): Promise<void> {
    if (!(await this.repo.deleteProvider(id))) throw new NotFoundException("provider not found")
  }

  async testProvider(id: string): Promise<AiProviderTestResponse> {
    const target = await this.target(id)
    if (!target) return { ok: false, httpStatus: null, error: "API key unreadable" }
    try {
      await this.adapter.listModels(target)
      return { ok: true, httpStatus: 200, error: null }
    } catch (err) {
      if (err instanceof ProviderError) return { ok: false, httpStatus: err.httpStatus, error: err.message }
      throw err
    }
  }

  async catalog(id: string): Promise<AiCatalogResponse> {
    const target = await this.target(id)
    if (!target) throw new BadGatewayException("API key unreadable")
    try {
      return { models: await this.adapter.listModels(target) }
    } catch (err) {
      if (err instanceof ProviderError) throw new BadGatewayException(err.message)
      throw err
    }
  }

  listModels(): Promise<AiModelResponse[]> {
    return this.repo.listModels()
  }

  async createModel(input: AiModelCreateInput): Promise<AiModelResponse> {
    if (!(await this.repo.findProvider(input.providerId))) throw new NotFoundException("provider not found")
    const { id } = await this.unique("this provider already has that model", () => this.repo.insertModel(input))
    return this.model(id)
  }

  async updateModel(id: string, input: AiModelUpdateInput): Promise<AiModelResponse> {
    if (!(await this.repo.updateModel(id, input))) throw new NotFoundException("model not found")
    return this.model(id)
  }

  async deleteModel(id: string): Promise<void> {
    if (!(await this.repo.deleteModel(id))) throw new NotFoundException("model not found")
  }

  async getFallback(): Promise<AiFallbackResponse> {
    const profile = await this.repo.defaultProfile()
    return { profileName: profile.name, models: inFallbackOrder(await this.repo.listModels()) }
  }

  async setFallback(modelIds: string[]): Promise<AiFallbackResponse> {
    if (new Set(modelIds).size !== modelIds.length) throw new BadRequestException("a model appears more than once")
    const models = new Map((await this.repo.listModels()).map((m) => [m.id, m]))
    for (const id of modelIds) {
      const model = models.get(id)
      if (!model) throw new BadRequestException(`unknown model ${id}`)
      // A model disabled while in the order may stay (the gateway skips it); it can't be newly added.
      if (!model.enabled && model.fallbackPosition === null) throw new BadRequestException(`model ${model.modelId} is disabled`)
    }
    const profile = await this.repo.defaultProfile()
    await this.db.transaction((tx) => this.repo.replaceFallback(profile.id, modelIds, tx))
    return { profileName: profile.name, models: inFallbackOrder(await this.repo.listModels()) }
  }

  private async model(id: string): Promise<AiModelResponse> {
    const model = await this.repo.findModel(id)
    if (!model) throw new NotFoundException("model not found")
    return model
  }

  // null when the stored key can't be decrypted
  private async target(id: string): Promise<ProviderTarget | null> {
    const provider = await this.repo.findProvider(id)
    if (!provider) throw new NotFoundException("provider not found")
    try {
      return { name: provider.name, baseUrl: provider.baseUrl, apiKey: this.box().decrypt(provider.apiKeyEnc) }
    } catch (err) {
      if (err instanceof ServiceUnavailableException) throw err
      return null
    }
  }

  private sealKey(apiKey: string): { apiKeyEnc: string; apiKeyLast4: string } {
    return { apiKeyEnc: this.box().encrypt(apiKey), apiKeyLast4: apiKey.slice(-4) }
  }

  private box(): SecretBox {
    if (!this.secretBox) throw new ServiceUnavailableException("AI_KEYS_ENCRYPTION_KEY is not set")
    return this.secretBox
  }

  private async unique<T>(message: string, write: () => Promise<T>): Promise<T> {
    try {
      return await write()
    } catch (err) {
      if (isUniqueViolation(err)) throw new ConflictException(message)
      throw err
    }
  }
}

function toProviderResponse(row: ProviderRow): AiProviderResponse {
  return { id: row.id, name: row.name, baseUrl: row.baseUrl, apiKeyLast4: row.apiKeyLast4, enabled: row.enabled, createdAt: row.createdAt.toISOString() }
}

function trimSlash(url: string): string {
  return url.replace(/\/+$/, "")
}

function inFallbackOrder(models: AiModelResponse[]): AiModelResponse[] {
  return models.filter((m) => m.fallbackPosition !== null).sort((a, b) => a.fallbackPosition! - b.fallbackPosition!)
}
