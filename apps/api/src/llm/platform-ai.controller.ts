import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from "@nestjs/common"
import {
  aiFallbackOrderSchema,
  aiModelCreateSchema,
  aiModelUpdateSchema,
  aiProviderCreateSchema,
  aiProviderUpdateSchema,
  aiOrgUsageQuerySchema,
  aiUsageQuerySchema,
  type AiOrgUsageResponse,
  type AiUsageResponse,
  type AiCatalogResponse,
  type AiFallbackResponse,
  type AiModelResponse,
  type AiProviderResponse,
  type AiProviderTestResponse,
} from "@gembala/shared"
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from "@nestjs/swagger"
import { createZodDto } from "nestjs-zod"
import { RequirePlatformAdmin } from "../authz/decorators"
import {
  AiCatalogResponseDto,
  AiFallbackResponseDto,
  AiModelResponseDto,
  AiProviderResponseDto,
  AiProviderTestResponseDto,
  AiOrgUsageResponseDto,
  AiUsageResponseDto,
} from "../swagger/response-dtos"
import { LlmAdminService } from "./llm-admin.service"
import { LlmUsageService } from "./llm-usage.service"

class AiProviderCreateDto extends createZodDto(aiProviderCreateSchema) {}
class AiProviderUpdateDto extends createZodDto(aiProviderUpdateSchema) {}
class AiModelCreateDto extends createZodDto(aiModelCreateSchema) {}
class AiModelUpdateDto extends createZodDto(aiModelUpdateSchema) {}
class AiFallbackOrderDto extends createZodDto(aiFallbackOrderSchema) {}
class AiUsageQueryDto extends createZodDto(aiUsageQuerySchema) {}
class AiOrgUsageQueryDto extends createZodDto(aiOrgUsageQuerySchema) {}

const NO_ENCRYPTION_KEY = "AI_KEYS_ENCRYPTION_KEY is not set on the server"

@ApiTags("Platform AI")
@RequirePlatformAdmin()
@Controller("platform/ai")
export class PlatformAiController {
  constructor(
    private readonly admin: LlmAdminService,
    private readonly usageService: LlmUsageService,
  ) {}

  @ApiOperation({ summary: "List AI providers (API keys are never returned)" })
  @ApiOkResponse({ type: [AiProviderResponseDto] })
  @Get("providers")
  listProviders(): Promise<AiProviderResponse[]> {
    return this.admin.listProviders()
  }

  @ApiOperation({ summary: "Add an OpenAI-compatible AI provider; the API key is stored encrypted" })
  @ApiCreatedResponse({ type: AiProviderResponseDto })
  @ApiConflictResponse({ description: "A provider with this name already exists" })
  @ApiServiceUnavailableResponse({ description: NO_ENCRYPTION_KEY })
  @Post("providers")
  createProvider(@Body() dto: AiProviderCreateDto): Promise<AiProviderResponse> {
    return this.admin.createProvider(dto)
  }

  @ApiOperation({ summary: "Edit a provider; omit apiKey to keep the stored key (a new base URL requires a new apiKey)" })
  @ApiOkResponse({ type: AiProviderResponseDto })
  @ApiBadRequestResponse({ description: "The base URL changed without a new API key" })
  @ApiNotFoundResponse({ description: "Provider not found" })
  @ApiConflictResponse({ description: "A provider with this name already exists" })
  @ApiServiceUnavailableResponse({ description: NO_ENCRYPTION_KEY })
  @Patch("providers/:id")
  updateProvider(@Param("id", ParseUUIDPipe) id: string, @Body() dto: AiProviderUpdateDto): Promise<AiProviderResponse> {
    return this.admin.updateProvider(id, dto)
  }

  @ApiOperation({ summary: "Delete a provider and its models" })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: "Provider not found" })
  @HttpCode(204)
  @Delete("providers/:id")
  deleteProvider(@Param("id", ParseUUIDPipe) id: string): Promise<void> {
    return this.admin.deleteProvider(id)
  }

  @ApiOperation({ summary: "Check a provider's URL and key by listing its models" })
  @ApiOkResponse({ type: AiProviderTestResponseDto })
  @ApiNotFoundResponse({ description: "Provider not found" })
  @ApiServiceUnavailableResponse({ description: NO_ENCRYPTION_KEY })
  @HttpCode(200)
  @Post("providers/:id/test")
  testProvider(@Param("id", ParseUUIDPipe) id: string): Promise<AiProviderTestResponse> {
    return this.admin.testProvider(id)
  }

  @ApiOperation({ summary: "List the models a provider offers, with prices where it reports them" })
  @ApiOkResponse({ type: AiCatalogResponseDto })
  @ApiNotFoundResponse({ description: "Provider not found" })
  @ApiBadGatewayResponse({ description: "The provider refused or failed the request" })
  @ApiServiceUnavailableResponse({ description: NO_ENCRYPTION_KEY })
  @Get("providers/:id/catalog")
  catalog(@Param("id", ParseUUIDPipe) id: string): Promise<AiCatalogResponse> {
    return this.admin.catalog(id)
  }

  @ApiOperation({ summary: "List configured models with their place in the fallback order" })
  @ApiOkResponse({ type: [AiModelResponseDto] })
  @Get("models")
  listModels(): Promise<AiModelResponse[]> {
    return this.admin.listModels()
  }

  @ApiOperation({ summary: "Add a model offered by a provider" })
  @ApiCreatedResponse({ type: AiModelResponseDto })
  @ApiNotFoundResponse({ description: "Provider not found" })
  @ApiConflictResponse({ description: "This provider already has that model" })
  @Post("models")
  createModel(@Body() dto: AiModelCreateDto): Promise<AiModelResponse> {
    return this.admin.createModel(dto)
  }

  @ApiOperation({ summary: "Edit a model's label, prices or enabled state" })
  @ApiOkResponse({ type: AiModelResponseDto })
  @ApiNotFoundResponse({ description: "Model not found" })
  @Patch("models/:id")
  updateModel(@Param("id", ParseUUIDPipe) id: string, @Body() dto: AiModelUpdateDto): Promise<AiModelResponse> {
    return this.admin.updateModel(id, dto)
  }

  @ApiOperation({ summary: "Delete a model (also removes it from the fallback order)" })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: "Model not found" })
  @HttpCode(204)
  @Delete("models/:id")
  deleteModel(@Param("id", ParseUUIDPipe) id: string): Promise<void> {
    return this.admin.deleteModel(id)
  }

  @ApiOperation({ summary: "Get the fallback order the Telegram bot tries models in" })
  @ApiOkResponse({ type: AiFallbackResponseDto })
  @Get("fallback")
  getFallback(): Promise<AiFallbackResponse> {
    return this.admin.getFallback()
  }

  @ApiOperation({ summary: "Replace the fallback order" })
  @ApiOkResponse({ type: AiFallbackResponseDto })
  @ApiBadRequestResponse({ description: "A model is unknown, disabled or listed twice" })
  @Put("fallback")
  setFallback(@Body() dto: AiFallbackOrderDto): Promise<AiFallbackResponse> {
    return this.admin.setFallback(dto.modelIds)
  }

  @ApiOperation({ summary: "AI calls, errors, tokens and cost per organization or per model over a date range (UTC days, `to` inclusive)" })
  @ApiOkResponse({ type: AiUsageResponseDto })
  @ApiBadRequestResponse({ description: "`from` is after `to`, or the range is longer than 366 days" })
  @Get("usage")
  usage(@Query() query: AiUsageQueryDto): Promise<AiUsageResponse> {
    return this.usageService.usage(query)
  }

  @ApiOperation({ summary: "One organization's AI usage per person and per model over a date range" })
  @ApiOkResponse({ type: AiOrgUsageResponseDto })
  @ApiBadRequestResponse({ description: "`from` is after `to`, or the range is longer than 366 days" })
  @ApiNotFoundResponse({ description: "Organization not found" })
  @Get("usage/orgs/:orgId")
  orgUsage(@Param("orgId", ParseUUIDPipe) orgId: string, @Query() query: AiOrgUsageQueryDto): Promise<AiOrgUsageResponse> {
    return this.usageService.orgUsage(orgId, query)
  }
}
