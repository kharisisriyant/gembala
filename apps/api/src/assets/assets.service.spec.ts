import { ConflictException, NotFoundException } from "@nestjs/common"
import { AssetsService } from "./assets.service"
import type { AssetsRepository } from "./assets.repository"

function makeRepo(): jest.Mocked<AssetsRepository> {
  return {
    listByOrg: jest.fn(),
    findByIdInOrg: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  } as unknown as jest.Mocked<AssetsRepository>
}

const orgId = "org-1"
const row = {
  id: "asset-1",
  orgId,
  name: "Church Van",
  category: "vehicle" as const,
  description: "B 1234 XY",
  isActive: true,
  createdAt: new Date(),
}

describe("AssetsService", () => {
  let repo: jest.Mocked<AssetsRepository>
  let bookings: { resourceBookingStats: jest.Mock }
  let service: AssetsService

  beforeEach(() => {
    repo = makeRepo()
    bookings = { resourceBookingStats: jest.fn().mockResolvedValue({ total: 0, upcoming: 0 }) }
    service = new AssetsService(repo, bookings as any)
  })

  it("sorts assets by name", async () => {
    repo.listByOrg.mockResolvedValue([
      { ...row, id: "2", name: "Zeta" },
      { ...row, id: "1", name: "Alpha" },
    ])
    expect((await service.list(orgId)).map((a) => a.name)).toEqual(["Alpha", "Zeta"])
  })

  it("404s on an asset outside the org", async () => {
    repo.findByIdInOrg.mockResolvedValue(undefined as any)
    await expect(service.detail(orgId, "x")).rejects.toThrow(NotFoundException)
  })

  it("creates with its category", async () => {
    repo.insert.mockResolvedValue(row)
    const result = await service.create(orgId, { name: "Church Van", category: "vehicle", description: "B 1234 XY", isActive: true })
    expect(repo.insert).toHaveBeenCalledWith(orgId, expect.objectContaining({ category: "vehicle" }))
    expect(result).toEqual({ id: "asset-1", name: "Church Van", category: "vehicle", description: "B 1234 XY", isActive: true })
  })

  it("updates only the fields given", async () => {
    repo.findByIdInOrg.mockResolvedValue(row)
    repo.update.mockResolvedValue({ ...row, isActive: false })
    await service.update(orgId, row.id, { isActive: false })
    expect(repo.update).toHaveBeenCalledWith(orgId, row.id, { isActive: false })
  })

  describe("remove", () => {
    it("checks existence before deleting", async () => {
      repo.findByIdInOrg.mockResolvedValue(undefined as any)
      await expect(service.remove(orgId, "x")).rejects.toThrow(NotFoundException)
      expect(repo.delete).not.toHaveBeenCalled()
    })

    it("deletes an asset nobody booked", async () => {
      repo.findByIdInOrg.mockResolvedValue(row)
      await service.remove(orgId, row.id)
      expect(bookings.resourceBookingStats).toHaveBeenCalledWith(orgId, { type: "asset", id: row.id }, expect.any(Date))
      expect(repo.delete).toHaveBeenCalledWith(orgId, row.id)
    })

    it("refuses while bookings are ahead", async () => {
      repo.findByIdInOrg.mockResolvedValue(row)
      bookings.resourceBookingStats.mockResolvedValue({ total: 2, upcoming: 1 })
      await expect(service.remove(orgId, row.id)).rejects.toThrow(/upcoming/)
      expect(repo.delete).not.toHaveBeenCalled()
    })

    it("refuses an asset with only past bookings", async () => {
      repo.findByIdInOrg.mockResolvedValue(row)
      bookings.resourceBookingStats.mockResolvedValue({ total: 2, upcoming: 0 })
      await expect(service.remove(orgId, row.id)).rejects.toThrow(ConflictException)
      expect(repo.delete).not.toHaveBeenCalled()
    })
  })
})
