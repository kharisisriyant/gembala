import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from "@nestjs/common"
import { createZodDto } from "nestjs-zod"
import { assetCreateSchema, assetUpdateSchema, type AssetResponse } from "@gembala/shared"
import { ApiConflictResponse, ApiCreatedResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger"
import { AssetResponseDto } from "../swagger/response-dtos"
import { CurrentAuth, RequirePermission } from "../authz/decorators"
import type { AuthContext } from "../authz/auth-context"
import { AssetsService } from "./assets.service"

class AssetCreateDto extends createZodDto(assetCreateSchema) {}
class AssetUpdateDto extends createZodDto(assetUpdateSchema) {}

@ApiTags("Assets")
@Controller("assets")
export class AssetsController {
  constructor(private readonly assets: AssetsService) {}

  @ApiOperation({ summary: "List assets" })
  @ApiOkResponse({ type: [AssetResponseDto] })
  @RequirePermission("assets", "read")
  @Get()
  list(@CurrentAuth() auth: AuthContext): Promise<AssetResponse[]> {
    return this.assets.list(auth.orgId)
  }

  @ApiOperation({ summary: "Get an asset" })
  @ApiOkResponse({ type: AssetResponseDto })
  @ApiNotFoundResponse({ description: "Asset not found" })
  @RequirePermission("assets", "read")
  @Get(":id")
  detail(
    @CurrentAuth() auth: AuthContext,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<AssetResponse> {
    return this.assets.detail(auth.orgId, id)
  }

  @ApiOperation({ summary: "Create an asset" })
  @ApiCreatedResponse({ type: AssetResponseDto })
  @RequirePermission("assets", "create")
  @Post()
  create(@CurrentAuth() auth: AuthContext, @Body() dto: AssetCreateDto): Promise<AssetResponse> {
    return this.assets.create(auth.orgId, dto)
  }

  @ApiOperation({ summary: "Update an asset" })
  @ApiOkResponse({ type: AssetResponseDto })
  @ApiNotFoundResponse({ description: "Asset not found" })
  @RequirePermission("assets", "update")
  @Patch(":id")
  update(
    @CurrentAuth() auth: AuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: AssetUpdateDto,
  ): Promise<AssetResponse> {
    return this.assets.update(auth.orgId, id, dto)
  }

  @ApiOperation({ summary: "Delete an asset" })
  @ApiNoContentResponse({ description: "Deleted" })
  @ApiNotFoundResponse({ description: "Asset not found" })
  @ApiConflictResponse({ description: "Asset has bookings; deactivate it instead" })
  @RequirePermission("assets", "delete")
  @HttpCode(204)
  @Delete(":id")
  async remove(@CurrentAuth() auth: AuthContext, @Param("id", ParseUUIDPipe) id: string): Promise<void> {
    await this.assets.remove(auth.orgId, id)
  }
}
