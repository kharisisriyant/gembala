import { ConflictException, Injectable, NotFoundException } from "@nestjs/common"
import type { AssetCreateInput, AssetResponse, AssetUpdateInput } from "@gembala/shared"
import { BookingsRepository } from "../bookings/bookings.repository"
import { assets } from "../db/schema"
import { AssetsRepository } from "./assets.repository"

function toResponse(row: typeof assets.$inferSelect): AssetResponse {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    description: row.description,
    isActive: row.isActive,
  }
}

@Injectable()
export class AssetsService {
  constructor(private readonly assets: AssetsRepository, private readonly bookings: BookingsRepository) {}

  async list(orgId: string): Promise<AssetResponse[]> {
    const rows = await this.assets.listByOrg(orgId)
    return rows.map(toResponse).sort((a, b) => a.name.localeCompare(b.name))
  }

  async detail(orgId: string, id: string): Promise<AssetResponse> {
    const row = await this.assets.findByIdInOrg(orgId, id)
    if (!row) throw new NotFoundException("asset not found")
    return toResponse(row)
  }

  async create(orgId: string, input: AssetCreateInput): Promise<AssetResponse> {
    const row = await this.assets.insert(orgId, {
      orgId,
      name: input.name,
      category: input.category,
      description: input.description,
      isActive: input.isActive,
    })
    return toResponse(row)
  }

  async update(orgId: string, id: string, input: AssetUpdateInput): Promise<AssetResponse> {
    await this.detail(orgId, id)

    const patch: Partial<typeof assets.$inferInsert> = {}
    if (input.name !== undefined) patch.name = input.name
    if (input.category !== undefined) patch.category = input.category
    if (input.description !== undefined) patch.description = input.description
    if (input.isActive !== undefined) patch.isActive = input.isActive

    return toResponse(await this.assets.update(orgId, id, patch))
  }

  async remove(orgId: string, id: string): Promise<void> {
    await this.detail(orgId, id)
    // Booking history stays tied to the asset, so only one nobody ever booked can go.
    const stats = await this.bookings.resourceBookingStats(orgId, { type: "asset", id }, new Date())
    if (stats.upcoming > 0) throw new ConflictException("asset has upcoming bookings; cancel them or deactivate the asset")
    if (stats.total > 0) throw new ConflictException("asset has booking history; deactivate it instead")
    await this.assets.delete(orgId, id)
  }
}
