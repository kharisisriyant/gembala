import { Controller, Get } from "@nestjs/common"
import { ApiOkResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags } from "@nestjs/swagger"
import type { HealthResponse } from "@gembala/shared"
import { Public } from "../authz/decorators"
import { HealthResponseDto } from "../swagger/response-dtos"
import { HealthService } from "./health.service"

@ApiTags("Health")
@Controller("health")
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @ApiOperation({ summary: "Check that the API is up and can reach its database" })
  @ApiOkResponse({ type: HealthResponseDto })
  @ApiServiceUnavailableResponse({ description: "Database unavailable" })
  @Public()
  @Get()
  check(): Promise<HealthResponse> {
    return this.health.check()
  }
}
