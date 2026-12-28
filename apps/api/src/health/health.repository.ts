import { Injectable } from "@nestjs/common"
import { sql } from "drizzle-orm"
import { InjectDb, type Db } from "../db/drizzle.module"

@Injectable()
export class HealthRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  async ping(): Promise<void> {
    await this.db.execute(sql`select 1`)
  }
}
