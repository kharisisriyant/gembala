import { describe, expect, it } from "vitest"
import { canTransition, deriveInviteStatus, inviteLifecycle } from "./lifecycle.js"

const now = new Date("2026-06-01T00:00:00Z")
const later = new Date("2026-06-02T00:00:00Z")
const earlier = new Date("2026-05-31T00:00:00Z")

describe("invite lifecycle", () => {
  it.each([
    ["pending", { acceptedAt: null, revokedAt: null, expiresAt: later }],
    ["expired", { acceptedAt: null, revokedAt: null, expiresAt: earlier }],
    ["accepted", { acceptedAt: earlier, revokedAt: null, expiresAt: earlier }],
    ["revoked", { acceptedAt: earlier, revokedAt: earlier, expiresAt: later }],
  ] as const)("derives %s", (status, row) => {
    expect(deriveInviteStatus(row, now)).toBe(status)
  })

  it("only lets a pending invite be revoked", () => {
    expect(canTransition(inviteLifecycle, "pending", "revoked")).toBe(true)
    expect(canTransition(inviteLifecycle, "accepted", "revoked")).toBe(false)
  })
})
