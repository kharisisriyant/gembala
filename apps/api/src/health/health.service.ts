import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common"
import type { HealthResponse } from "@gembala/shared"
import { HealthRepository } from "./health.repository"

@Injectable()
export class HealthService {
  private readonly log = new Logger("Health")

  constructor(private readonly health: HealthRepository) {}

  // Postgres only: with Redis down the API still serves requests, and queued
  // notifications are relayed once it is back.
  async check(): Promise<HealthResponse> {
    try {
      await this.health.ping()
    } catch (err) {
      this.log.error(err instanceof Error ? err.message : String(err))
      throw new ServiceUnavailableException("database unavailable")
    }
    return { status: "ok" }
  }
}
