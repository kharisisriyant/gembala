import { sql } from "drizzle-orm"
import type { Db, Tx } from "../db/drizzle.module"
import { authRateLimits } from "./auth.schema"

// Fixed-window counter, shared by auth and the public roster links. A single
// upsert, so parallel requests cannot all read the same count and slip through.
export async function consumeRateLimit(tx: Db | Tx, key: string, limit: number, windowMs: number): Promise<boolean> {
  const now = new Date()
  const cutoff = new Date(now.getTime() - windowMs)
  const expired = sql`${authRateLimits.windowStartedAt} <= ${cutoff.toISOString()}::timestamptz`
  const [row] = await tx
    .insert(authRateLimits)
    .values({ key, count: 1, windowStartedAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: authRateLimits.key,
      set: {
        count: sql`case when ${expired} then 1 else ${authRateLimits.count} + 1 end`,
        windowStartedAt: sql`case when ${expired} then ${now.toISOString()}::timestamptz else ${authRateLimits.windowStartedAt} end`,
        updatedAt: now,
      },
    })
    .returning({ count: authRateLimits.count })
  return row.count <= limit
}
