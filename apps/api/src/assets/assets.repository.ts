import { Injectable } from "@nestjs/common"
import { and, eq } from "drizzle-orm"
import { InjectDb, type Db, type Tx } from "../db/drizzle.module"
import { assets } from "../db/schema"

export type AssetInsert = typeof assets.$inferInsert
export type AssetPatch = Partial<typeof assets.$inferInsert>

@Injectable()
export class AssetsRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  async listByOrg(orgId: string, tx: Db | Tx = this.db) {
    return tx.select().from(assets).where(eq(assets.orgId, orgId))
  }

  async findByIdInOrg(orgId: string, id: string, tx: Db | Tx = this.db) {
    const [row] = await tx
      .select()
      .from(assets)
      .where(and(eq(assets.id, id), eq(assets.orgId, orgId)))
    return row
  }

  async insert(orgId: string, input: AssetInsert, tx: Db | Tx = this.db) {
    const [row] = await tx
      .insert(assets)
      .values({ ...input, orgId })
      .returning()
    return row
  }

  async update(orgId: string, id: string, patch: AssetPatch, tx: Db | Tx = this.db) {
    const [row] = await tx
      .update(assets)
      .set(patch)
      .where(and(eq(assets.id, id), eq(assets.orgId, orgId)))
      .returning()
    return row
  }

  async delete(orgId: string, id: string, tx: Db | Tx = this.db) {
    await tx.delete(assets).where(and(eq(assets.id, id), eq(assets.orgId, orgId)))
  }
}
