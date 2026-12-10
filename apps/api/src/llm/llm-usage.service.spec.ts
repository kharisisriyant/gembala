import { BadRequestException, NotFoundException } from "@nestjs/common"
import { LlmUsageService } from "./llm-usage.service"

function aggregate(overrides: Record<string, unknown> = {}) {
  return { key: "k", label: "L", calls: 2, errors: 1, inputTokens: 100, outputTokens: 50, costUsd: "0.01230000", unpricedCalls: 0, avgLatencyMs: "812.6", ...overrides }
}

describe("LlmUsageService", () => {
  let repo: Record<string, jest.Mock>
  let service: LlmUsageService

  beforeEach(() => {
    repo = { usageByOrg: jest.fn(), usageByModel: jest.fn(), usageByUser: jest.fn(), usageByModelForOrg: jest.fn(), findOrgName: jest.fn() }
    service = new LlmUsageService(repo as any)
  })

  it("queries the range in UTC days with `to` inclusive", async () => {
    repo.usageByOrg.mockResolvedValue([])
    await service.usage({ from: "2026-11-01", to: "2026-11-30", groupBy: "org" })
    expect(repo.usageByOrg).toHaveBeenCalledWith(new Date("2026-11-01T00:00:00Z"), new Date("2026-12-01T00:00:00Z"))
  })

  it("maps aggregates to numbers and sorts by cost, highest first", async () => {
    repo.usageByModel.mockResolvedValue([aggregate({ key: "cheap", costUsd: "0.5" }), aggregate({ key: "dear", costUsd: "4.12", avgLatencyMs: null })])
    const result = await service.usage({ from: "2026-11-01", to: "2026-11-30", groupBy: "model" })
    expect(result).toEqual({
      from: "2026-11-01",
      to: "2026-11-30",
      rows: [
        { key: "dear", label: "L", calls: 2, errors: 1, inputTokens: 100, outputTokens: 50, costUsd: 4.12, unpricedCalls: 0, avgLatencyMs: 0 },
        { key: "cheap", label: "L", calls: 2, errors: 1, inputTokens: 100, outputTokens: 50, costUsd: 0.5, unpricedCalls: 0, avgLatencyMs: 813 },
      ],
    })
  })

  it("rejects a range that ends before it starts", async () => {
    await expect(service.usage({ from: "2026-11-30", to: "2026-11-01", groupBy: "org" })).rejects.toThrow(BadRequestException)
  })

  it("rejects a range longer than 366 days", async () => {
    await expect(service.usage({ from: "2025-01-01", to: "2026-01-03", groupBy: "org" })).rejects.toThrow(BadRequestException)
  })

  describe("orgUsage", () => {
    it("is not found for an unknown organization", async () => {
      repo.findOrgName.mockResolvedValue(undefined)
      await expect(service.orgUsage("org-9", { from: "2026-11-01", to: "2026-11-30" })).rejects.toThrow(NotFoundException)
    })

    it("breaks one org's usage down by person and by model, marking deleted users", async () => {
      repo.findOrgName.mockResolvedValue("GKI")
      repo.usageByUser.mockResolvedValue([aggregate({ key: "u1", label: "Ana (ana@x.org)" }), aggregate({ key: null, label: null, costUsd: "0" })])
      repo.usageByModelForOrg.mockResolvedValue([aggregate({ key: "router/m1", label: "router/m1" })])

      const result = await service.orgUsage("org-1", { from: "2026-11-01", to: "2026-11-30" })

      expect(repo.usageByUser).toHaveBeenCalledWith("org-1", new Date("2026-11-01T00:00:00Z"), new Date("2026-12-01T00:00:00Z"))
      expect(result.orgName).toBe("GKI")
      // The web translates key "deleted"; the API sends no user-facing copy for it.
      expect(result.byUser.map((r) => [r.key, r.label])).toEqual([["u1", "Ana (ana@x.org)"], ["deleted", ""]])
      expect(result.byModel[0].key).toBe("router/m1")
    })
  })
})
