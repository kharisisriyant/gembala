import { Injectable } from "@nestjs/common"
import { and, eq } from "drizzle-orm"
import { InjectDb, type Db, type Tx } from "../db/drizzle.module"
import { events } from "../db/schema"

export type EventInsert = typeof events.$inferInsert
export type EventPatch = Partial<typeof events.$inferInsert>

@Injectable()
export class EventsRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  async listByOrg(orgId: string, tx: Db | Tx = this.db) {
    return tx.select().from(events).where(eq(events.orgId, orgId))
  }

  async findByIdInOrg(orgId: string, id: string, tx: Db | Tx = this.db) {
    const [row] = await tx.select().from(events).where(and(eq(events.id, id), eq(events.orgId, orgId)))
    return row
  }

  async insert(input: EventInsert, tx: Db | Tx = this.db) {
    const [row] = await tx.insert(events).values(input).returning()
    return row
  }

  async update(orgId: string, id: string, patch: EventPatch, tx: Db | Tx = this.db) {
    const [row] = await tx
      .update(events)
      .set(patch)
      .where(and(eq(events.id, id), eq(events.orgId, orgId)))
      .returning()
    return row
  }

  async delete(orgId: string, id: string, tx: Db | Tx = this.db) {
    await tx.delete(events).where(and(eq(events.id, id), eq(events.orgId, orgId)))
  }
}
