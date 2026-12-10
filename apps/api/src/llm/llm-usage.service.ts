import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common"
import type { AiOrgUsageQueryInput, AiOrgUsageResponse, AiUsageQueryInput, AiUsageResponse, AiUsageRow } from "@gembala/shared"
import { LlmRepository, type UsageAggregate } from "./llm.repository"

const DAY_MS = 24 * 60 * 60 * 1000
const MAX_RANGE_DAYS = 366

// AI cost and call counts, from the per-attempt rows LlmGateway records.
// Days are UTC calendar days; `to` is inclusive.
@Injectable()
export class LlmUsageService {
  constructor(private readonly repo: LlmRepository) {}

  async usage(query: AiUsageQueryInput): Promise<AiUsageResponse> {
    const [from, until] = range(query.from, query.to)
    const rows = query.groupBy === "model" ? await this.repo.usageByModel(from, until) : await this.repo.usageByOrg(from, until)
    return { from: query.from, to: query.to, rows: toRows(rows) }
  }

  async orgUsage(orgId: string, query: AiOrgUsageQueryInput): Promise<AiOrgUsageResponse> {
    const [from, until] = range(query.from, query.to)
    const orgName = await this.repo.findOrgName(orgId)
    if (orgName === undefined) throw new NotFoundException("organization not found")
    const [byUser, byModel] = await Promise.all([this.repo.usageByUser(orgId, from, until), this.repo.usageByModelForOrg(orgId, from, until)])
    return { from: query.from, to: query.to, orgId, orgName, byUser: toRows(byUser), byModel: toRows(byModel) }
  }
}

function range(fromDay: string, toDay: string): [Date, Date] {
  const from = new Date(`${fromDay}T00:00:00Z`)
  const until = new Date(new Date(`${toDay}T00:00:00Z`).getTime() + DAY_MS)
  const days = (until.getTime() - from.getTime()) / DAY_MS
  if (days < 1) throw new BadRequestException("`from` must not be after `to`")
  if (days > MAX_RANGE_DAYS) throw new BadRequestException(`the range can cover at most ${MAX_RANGE_DAYS} days`)
  return [from, until]
}

function toRows(rows: UsageAggregate[]): AiUsageRow[] {
  return rows
    .map((r) => ({
      key: r.key ?? "deleted",
      // Usage by a since-deleted user: key "deleted", label left for the client to localize.
      label: r.label ?? "",
      calls: r.calls,
      errors: r.errors,
      inputTokens: r.inputTokens,
      outputTokens: r.outputTokens,
      costUsd: Number(r.costUsd),
      unpricedCalls: r.unpricedCalls,
      avgLatencyMs: r.avgLatencyMs === null ? 0 : Math.round(Number(r.avgLatencyMs)),
    }))
    .sort((a, b) => b.costUsd - a.costUsd)
}
