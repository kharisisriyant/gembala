import { Logger, ServiceUnavailableException } from "@nestjs/common"
import type { HealthRepository } from "./health.repository"
import { HealthService } from "./health.service"

describe("HealthService", () => {
  const repo = { ping: jest.fn() }
  const service = new HealthService(repo as unknown as HealthRepository)

  it("reports ok while the database answers", async () => {
    repo.ping.mockResolvedValue(undefined)
    await expect(service.check()).resolves.toEqual({ status: "ok" })
  })

  it("answers 503 without leaking the database error", async () => {
    jest.spyOn(Logger.prototype, "error").mockImplementation()
    repo.ping.mockRejectedValue(new Error("connect ECONNREFUSED db-host:5432"))
    await expect(service.check()).rejects.toThrow(new ServiceUnavailableException("database unavailable"))
  })
})
