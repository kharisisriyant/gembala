import { BadRequestException, NotFoundException } from "@nestjs/common"
import { addDays, todayInZone } from "@gembala/shared"
import { TelegramAgentService, clampDays, systemPrompt } from "./telegram-agent.service"
import { WRITE_TOOLS } from "./telegram-actions"
import { TELEGRAM_TOOLS } from "./telegram-tools"
import type { AuthContext } from "../authz/auth-context"

const MEMBER_A = "11111111-1111-4111-8111-111111111111"
const MEMBER_B = "22222222-2222-4222-8222-222222222222"
const MEMBER_C = "33333333-3333-4333-8333-333333333333"
const GROUP_1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
const GROUP_2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"

function makeAuth(permissions: string[] = [], isSystemAdmin = false): AuthContext {
  return {
    userId: "user-1",
    userName: "Leader",
    userEmail: "leader@example.com",
    orgId: "org-1",
    orgName: "Org",
    membershipId: "ms-1",
    roles: [],
    isSystemAdmin,
    isPlatformAdmin: false,
    permissions: new Set(permissions),
    scopeTagNames: ["youth"],
  }
}

const leader = makeAuth([
  "members:read",
  "members:update",
  "groups:read",
  "groups:update",
  "care_requests:read",
  "care_requests:create",
])
const noCare = makeAuth(["members:read", "groups:read", "groups:update"])

function careResponse(overrides: Record<string, unknown> = {}) {
  return {
    id: "req-1",
    memberId: MEMBER_A,
    memberName: "Andi",
    type: "prayer",
    body: "Pray for his mother's surgery",
    status: "open",
    source: "leader",
    submittedBy: { id: "user-1", name: "Leader" },
    assignedTo: { id: "user-1", name: "Leader" },
    dueAt: "2026-11-20",
    overdue: false,
    closedAt: null,
    closedBy: null,
    closeNote: null,
    createdAt: "2026-11-10T03:00:00.000Z",
    updatedAt: "2026-11-10T03:00:00.000Z",
    ...overrides,
  }
}

describe("TelegramAgentService.dispatchTool", () => {
  let members: { list: jest.Mock; detail: jest.Mock; create: jest.Mock; orgMembersWithTags: jest.Mock }
  let groups: { list: jest.Mock; requireVisibleGroup: jest.Mock; sessionsForGroup: jest.Mock }
  let attendance: { logSession: jest.Mock }
  let scope: { expandedScope: jest.Mock; memberVisible: jest.Mock }
  let care: { list: jest.Mock; create: jest.Mock }
  let notes: { create: jest.Mock }
  let moduleRef: { get: jest.Mock }
  let agent: TelegramAgentService

  const call = async (auth: AuthContext, name: string, args: unknown = {}) =>
    JSON.parse(await agent.dispatchTool(auth, name, JSON.stringify(args)))

  beforeEach(() => {
    members = { list: jest.fn(), detail: jest.fn(), create: jest.fn(), orgMembersWithTags: jest.fn() }
    groups = { list: jest.fn(), requireVisibleGroup: jest.fn(), sessionsForGroup: jest.fn() }
    attendance = { logSession: jest.fn() }
    scope = {
      expandedScope: jest.fn().mockResolvedValue("scope"),
      // C is tagged outside the caller's scope.
      memberVisible: jest.fn((_s: unknown, tags: string[]) => !tags.includes("other")),
    }
    care = { list: jest.fn(), create: jest.fn() }
    notes = { create: jest.fn() }
    moduleRef = { get: jest.fn().mockReturnValue(care) }
    agent = new TelegramAgentService(
      { complete: jest.fn() } as any,
      members as any,
      groups as any,
      attendance as any,
      scope as any,
      notes as any,
      moduleRef as any,
    )
  })

  it("advertises every dispatched tool", () => {
    expect(TELEGRAM_TOOLS.map((t) => t.function.name)).toEqual(
      expect.arrayContaining([
        "get_absence_report",
        "get_birthdays",
        "list_care_requests",
        "create_care_request",
        "log_session",
      ]),
    )
    expect(TELEGRAM_TOOLS.map((t) => t.function.name)).toContain("add_note")
  })

  describe("permissions", () => {
    it.each([
      ["list_members", "members:read"],
      ["get_member", "members:read"],
      ["list_groups", "groups:read"],
      ["list_sessions", "groups:read"],
      ["get_absence_report", "groups:read"],
      ["get_birthdays", "members:read"],
      ["list_care_requests", "care_requests:read"],
    ])("%s requires %s", async (tool, permission) => {
      expect(await call(makeAuth(), tool)).toEqual({ error: `missing permission: ${permission}` })
      // Mocks return nothing useful; only the absence of a permission error matters.
      const allowed = (await agent.dispatchTool(makeAuth([permission]), tool, "{}")) ?? ""
      expect(allowed).not.toMatch(/missing permission/)
    })

    it("covers every advertised tool", async () => {
      for (const tool of TELEGRAM_TOOLS) {
        expect(await call(makeAuth(), tool.function.name)).toEqual({ error: expect.stringMatching(/^missing permission: /) })
      }
    })

    it("never runs a write tool directly", async () => {
      const args = { name: "Budi", tags: ["youth"] }
      expect(await call(makeAuth([], true), "add_member", args)).toEqual({ error: "Unknown tool add_member" })
      expect(members.create).not.toHaveBeenCalled()
    })

    it("refuses unknown tools, even for a system admin", async () => {
      expect(await call(makeAuth([], true), "drop_tables")).toEqual({ error: "Unknown tool drop_tables" })
      expect(await call(makeAuth([], true), "constructor")).toEqual({ error: "Unknown tool constructor" })
    })
  })

  describe("get_absence_report", () => {
    const session = (date: string, presentIds: string[], excused: { memberId: string; reason: string }[] = []) => ({
      id: date,
      groupId: GROUP_1,
      date,
      presentIds,
      excused,
      topic: "",
      prayerNotes: "",
    })

    beforeEach(() => {
      members.orgMembersWithTags.mockResolvedValue([
        { id: MEMBER_A, name: "Andi", tags: ["youth"] },
        { id: MEMBER_B, name: "Budi", tags: ["youth"] },
        { id: MEMBER_C, name: "Citra", tags: ["other"] },
      ])
      groups.list.mockResolvedValue([
        {
          id: GROUP_1,
          name: "Youth A",
          members: [
            { id: MEMBER_A, name: "Andi" },
            { id: MEMBER_B, name: "Budi" },
            { id: MEMBER_C, name: "Citra" },
          ],
        },
        { id: GROUP_2, name: "Youth B", members: [{ id: MEMBER_A, name: "Andi" }] },
      ])
      groups.sessionsForGroup.mockImplementation(async (id: string) =>
        id === GROUP_1
          ? [
              session("2026-11-14", [], [{ memberId: MEMBER_B, reason: "sick" }]),
              session("2026-11-07", []),
              session("2026-10-31", [MEMBER_A, MEMBER_B]),
            ]
          : [],
      )
    })

    it("flags visible members with 2+ consecutive misses, skipping excused sessions", async () => {
      const res = await call(leader, "get_absence_report")
      expect(res).toEqual({
        threshold: 2,
        count: 1,
        members: [
          {
            memberId: MEMBER_A,
            name: "Andi",
            groupId: GROUP_1,
            groupName: "Youth A",
            missedSessions: 2,
            lastSeen: "2026-10-31",
          },
        ],
      })
    })

    it("filters by group after checking the group is visible", async () => {
      const res = await call(leader, "get_absence_report", { group_id: GROUP_2 })
      expect(groups.requireVisibleGroup).toHaveBeenCalledWith(leader, GROUP_2)
      expect(res.members).toEqual([])
      expect(groups.sessionsForGroup).not.toHaveBeenCalledWith(GROUP_1)
    })

    it("returns not-found for an out-of-scope group", async () => {
      groups.requireVisibleGroup.mockRejectedValue(new NotFoundException("group not found"))
      expect(await call(leader, "get_absence_report", { group_id: GROUP_2 })).toEqual({ error: "group not found" })
    })

    it("requires groups:read", async () => {
      const res = await call(makeAuth(["members:read"]), "get_absence_report")
      expect(res).toEqual({ error: "missing permission: groups:read" })
      expect(groups.list).not.toHaveBeenCalled()
    })
  })

  describe("get_birthdays", () => {
    const today = todayInZone()
    const dob = (daysAhead: number) => `1990${addDays(today, daysAhead).slice(4)}`

    beforeEach(() => {
      members.orgMembersWithTags.mockResolvedValue([
        { id: MEMBER_A, name: "Andi", tags: ["youth"], dateOfBirth: dob(3) },
        { id: MEMBER_B, name: "Budi", tags: ["youth"], dateOfBirth: dob(20) },
        { id: MEMBER_C, name: "Citra", tags: ["other"], dateOfBirth: dob(1) },
      ])
    })

    it("defaults to 7 days and only returns visible members", async () => {
      const res = await call(leader, "get_birthdays")
      expect(res.days).toBe(7)
      expect(res.today).toBe(today)
      expect(res.birthdays.map((b: { name: string }) => b.name)).toEqual(["Andi"])
      expect(res.birthdays[0]).toMatchObject({ memberId: MEMBER_A, daysUntil: 3, date: addDays(today, 3) })
    })

    it("widens the window when asked", async () => {
      const res = await call(leader, "get_birthdays", { days: 30 })
      expect(res.birthdays.map((b: { name: string }) => b.name)).toEqual(["Andi", "Budi"])
    })

    it("clamps days to 1..60 and falls back to 7 on junk", () => {
      expect(clampDays(undefined)).toBe(7)
      expect(clampDays("abc")).toBe(7)
      expect(clampDays(0)).toBe(1)
      expect(clampDays(-5)).toBe(1)
      expect(clampDays(365)).toBe(60)
      expect(clampDays("14")).toBe(14)
      expect(clampDays(2.6)).toBe(3)
    })

    it("reports the clamped window back to the model", async () => {
      expect((await call(leader, "get_birthdays", { days: 999 })).days).toBe(60)
    })

    it("requires members:read", async () => {
      const res = await call(makeAuth(["groups:read"]), "get_birthdays")
      expect(res).toEqual({ error: "missing permission: members:read" })
    })
  })

  describe("list_care_requests", () => {
    it("defaults to open requests and summarises each one", async () => {
      care.list.mockResolvedValue([careResponse({ overdue: true, body: "x".repeat(400) })])
      const res = await call(leader, "list_care_requests")
      expect(moduleRef.get).toHaveBeenCalled()
      expect(care.list).toHaveBeenCalledWith(leader, { status: "open" })
      expect(res.total).toBe(1)
      expect(res.requests[0]).toEqual({
        id: "req-1",
        memberId: MEMBER_A,
        memberName: "Andi",
        type: "prayer",
        status: "open",
        summary: `${"x".repeat(280)}…`,
        owner: "Leader",
        dueAt: "2026-11-20",
        overdue: true,
        createdAt: "2026-11-10",
      })
    })

    it("maps the optional filters onto the service query", async () => {
      care.list.mockResolvedValue([])
      await call(leader, "list_care_requests", {
        status: "all",
        type: "care",
        member_id: MEMBER_B,
        assigned_to_me: true,
        overdue_only: true,
      })
      expect(care.list).toHaveBeenCalledWith(leader, {
        type: "care",
        memberId: MEMBER_B,
        assignedToUserId: "me",
        overdue: true,
      })
    })

    it("rejects invalid filters", async () => {
      const res = await call(leader, "list_care_requests", { status: "pending", member_id: "Andi" })
      expect(res.error).toMatch(/^invalid arguments: status: .*; member_id: Invalid uuid/)
      expect(care.list).not.toHaveBeenCalled()
    })

    it("requires care_requests:read", async () => {
      const res = await call(noCare, "list_care_requests")
      expect(res).toEqual({ error: "missing permission: care_requests:read" })
      expect(care.list).not.toHaveBeenCalled()
    })

    it("lets a system admin through without explicit permissions", async () => {
      care.list.mockResolvedValue([])
      const res = await call(makeAuth([], true), "list_care_requests")
      expect(res).toEqual({ total: 0, shown: 0, requests: [] })
    })
  })
})

describe("TelegramAgentService.processMessage", () => {
  const auth = makeAuth(["members:read"])
  let gateway: { complete: jest.Mock }
  let members: { list: jest.Mock }
  let agent: TelegramAgentService

  beforeEach(() => {
    gateway = { complete: jest.fn() }
    members = { list: jest.fn().mockResolvedValue([]) }
    agent = new TelegramAgentService(gateway as any, members as any, {} as any, {} as any, {} as any, {} as any, { get: jest.fn() } as any)
  })

  it("says the assistant isn't configured and keeps no history", async () => {
    gateway.complete.mockResolvedValue({ ok: false, reason: "not_configured" })
    expect((await agent.processMessage(auth, "chat-1", "hi")).text).toBe("The AI assistant isn't configured yet.")

    gateway.complete.mockResolvedValue({ ok: true, message: { role: "assistant", content: "Hello" } })
    await agent.processMessage(auth, "chat-1", "again")
    const messages = gateway.complete.mock.calls[1][0].messages
    expect(messages.map((m: { role: string }) => m.role)).toEqual(["system", "user"])
  })

  it("tells the model today's date in the church's time zone, not UTC", async () => {
    // 18:30 UTC on Friday is already Saturday in Jakarta.
    expect(systemPrompt(new Date("2026-11-13T18:30:00Z"))).toContain("Today is Saturday, 2026-11-14 (Asia/Jakarta)")

    gateway.complete.mockResolvedValue({ ok: true, message: { role: "assistant", content: "Hello" } })
    await agent.processMessage(auth, "chat-1", "hi")
    expect(gateway.complete.mock.calls[0][0].messages[0].content).toContain(todayInZone())
  })

  it("apologises when every model failed", async () => {
    gateway.complete.mockResolvedValue({ ok: false, reason: "all_failed" })
    expect((await agent.processMessage(auth, "chat-1", "hi")).text).toBe("Sorry, something went wrong. Please try again.")
  })

  it("runs the tool loop through the gateway, attributing each call to the org and user", async () => {
    gateway.complete
      .mockResolvedValueOnce({
        ok: true,
        message: { role: "assistant", content: null, tool_calls: [{ id: "t1", type: "function", function: { name: "list_members", arguments: "{}" } }] },
      })
      .mockResolvedValueOnce({ ok: true, message: { role: "assistant", content: "No members found." } })

    expect((await agent.processMessage(auth, "chat-1", "who?")).text).toBe("No members found.")
    expect(gateway.complete).toHaveBeenCalledTimes(2)
    for (const call of gateway.complete.mock.calls) {
      expect(call[1]).toEqual({ orgId: "org-1", userId: "user-1", feature: "telegram" })
      expect(call[0].tools).toBe(TELEGRAM_TOOLS)
    }
    expect(gateway.complete.mock.calls[1][0].messages.at(-1)).toMatchObject({ role: "tool", tool_call_id: "t1" })
  })
})

describe("TelegramAgentService confirmations", () => {
  const CHAT = "chat-1"
  const writer = makeAuth(["members:read", "members:create", "members:update", "groups:create", "groups:update", "care_requests:create"])
  const group = {
    id: GROUP_1,
    name: "Youth A",
    leader: { id: MEMBER_A, name: "Andi" },
    scopeTag: "youth",
    members: [
      { id: MEMBER_A, name: "Andi" },
      { id: MEMBER_B, name: "Budi" },
      { id: MEMBER_C, name: "Citra" },
    ],
  }
  const sessionArgs = {
    group_id: GROUP_1,
    date: "2026-11-14",
    topic: "Psalm 23",
    present_member_ids: [MEMBER_A],
    excused: [{ member_id: MEMBER_B, reason: " sick " }],
  }

  let gateway: { complete: jest.Mock }
  let members: { create: jest.Mock; orgMembersWithTags: jest.Mock }
  let groups: { list: jest.Mock; create: jest.Mock; update: jest.Mock }
  let attendance: { logSession: jest.Mock }
  let notes: { create: jest.Mock }
  let care: { create: jest.Mock }
  let agent: TelegramAgentService

  // One user message in which the model makes these tool calls, then answers.
  const ask = (calls: [string, unknown][], auth = writer) => {
    gateway.complete
      .mockResolvedValueOnce({
        ok: true,
        message: {
          role: "assistant",
          content: null,
          tool_calls: calls.map(([name, args], i) => ({ id: `t${i}`, type: "function", function: { name, arguments: JSON.stringify(args) } })),
        },
      })
      .mockResolvedValueOnce({ ok: true, message: { role: "assistant", content: "Please check." } })
    return agent.processMessage(auth, CHAT, "do it")
  }
  const toolResult = () => JSON.parse(gateway.complete.mock.calls.at(-1)[0].messages.at(-1).content)

  beforeEach(() => {
    gateway = { complete: jest.fn() }
    members = {
      create: jest.fn().mockResolvedValue({ id: "m-new" }),
      orgMembersWithTags: jest.fn().mockResolvedValue([
        { id: MEMBER_A, name: "Andi", tags: ["youth"] },
        { id: MEMBER_B, name: "Budi", tags: ["youth"] },
        // Outside the caller's scope.
        { id: MEMBER_C, name: "Citra", tags: ["other"] },
      ]),
    }
    groups = {
      list: jest.fn().mockResolvedValue([group]),
      create: jest.fn().mockResolvedValue({ id: "g-new" }),
      update: jest.fn().mockResolvedValue({ id: GROUP_1 }),
    }
    attendance = { logSession: jest.fn().mockResolvedValue({ id: "s-new" }) }
    notes = { create: jest.fn().mockResolvedValue({ id: "n-new" }) }
    care = { create: jest.fn().mockResolvedValue({ id: "c-new" }) }
    const scope = { expandedScope: jest.fn(), memberVisible: (_s: unknown, tags: string[]) => !tags.includes("other") }
    agent = new TelegramAgentService(
      gateway as any,
      members as any,
      groups as any,
      attendance as any,
      scope as any,
      notes as any,
      { get: () => care } as any,
    )
  })

  afterEach(() => jest.restoreAllMocks())

  it("previews a session with names, including who will be absent, and saves only on Confirm", async () => {
    const { text, confirmation } = await ask([["log_session", sessionArgs]])
    expect(text).toBe("Please check.")
    expect(confirmation!.text).toBe(
      [
        "Log session for Youth A",
        "Date: 2026-11-14",
        "Topic: Psalm 23",
        "Present (1): Andi",
        "Excused (1): Budi (sick)",
        "Absent (1): Citra",
      ].join("\n"),
    )
    expect(toolResult()).toMatchObject({ status: "awaiting_confirmation", saved: false })
    expect(attendance.logSession).not.toHaveBeenCalled()

    expect(await agent.resolveConfirmation(writer, CHAT, confirmation!.id, true)).toBe("✅ Saved: Log session for Youth A")
    expect(attendance.logSession).toHaveBeenCalledWith(writer, GROUP_1, {
      date: "2026-11-14",
      topic: "Psalm 23",
      prayerNotes: "",
      presentIds: [MEMBER_A],
      excused: [{ memberId: MEMBER_B, reason: "sick" }],
    })
  })

  it("saves once when Confirm is tapped twice", async () => {
    const { confirmation } = await ask([["log_session", sessionArgs]])
    const replies = await Promise.all([1, 2].map(() => agent.resolveConfirmation(writer, CHAT, confirmation!.id, true)))
    expect(attendance.logSession).toHaveBeenCalledTimes(1)
    expect(replies[1]).toMatch(/expired or was replaced/)
  })

  it("saves nothing on Cancel, and Confirm no longer works", async () => {
    const { confirmation } = await ask([["add_note", { member_id: MEMBER_A, body: "Called" }]])
    expect(await agent.resolveConfirmation(writer, CHAT, confirmation!.id, false)).toBe("Cancelled. Nothing was saved.")
    await agent.resolveConfirmation(writer, CHAT, confirmation!.id, true)
    expect(notes.create).not.toHaveBeenCalled()
  })

  it("refuses a replaced, expired, or someone else's confirmation", async () => {
    const note = (body: string): [string, unknown][] => [["add_note", { member_id: MEMBER_A, body }]]
    const first = await ask(note("one"))
    const second = await ask(note("two"))
    expect(await agent.resolveConfirmation(writer, CHAT, first.confirmation!.id, true)).toMatch(/expired/)
    expect(await agent.resolveConfirmation({ ...writer, userId: "user-2" }, CHAT, second.confirmation!.id, true)).toMatch(/expired/)

    const third = await ask(note("three"))
    const later = Date.now() + 11 * 60 * 1000
    jest.spyOn(Date, "now").mockReturnValue(later)
    expect(await agent.resolveConfirmation(writer, CHAT, third.confirmation!.id, true)).toMatch(/expired/)
    expect(notes.create).not.toHaveBeenCalled()
  })

  it("checks permissions when staging and again when confirming", async () => {
    const readOnly = makeAuth(["members:read", "groups:read"])
    for (const tool of WRITE_TOOLS) {
      expect((await ask([[tool, {}]], readOnly)).confirmation).toBeUndefined()
      expect(toolResult().error).toMatch(/^missing permission: /)
    }

    const { confirmation } = await ask([["add_member", { name: "Dewi", tags: ["youth"] }]])
    expect(await agent.resolveConfirmation(readOnly, CHAT, confirmation!.id, true)).toBe(
      "⚠️ Not saved: Add member Dewi. missing permission: members:create",
    )
    expect(members.create).not.toHaveBeenCalled()
  })

  it.each([
    ["invalid arguments", "log_session", { ...sessionArgs, excused: [{ reason: "sick" }] }, /invalid arguments: excused\.0\.memberId/],
    ["a member marked twice", "log_session", { ...sessionArgs, excused: [{ member_id: MEMBER_A }] }, /only be listed once/],
    ["someone not on the roster", "log_session", { ...sessionArgs, present_member_ids: [GROUP_2] }, /not on the group's roster/],
    ["an unknown group", "log_session", { ...sessionArgs, group_id: GROUP_2 }, /group not found/],
    ["a name instead of an id", "add_note", { member_id: "Andi", body: "x" }, /member_id/],
    ["a member outside the scope", "create_care_request", { member_id: MEMBER_C, type: "prayer", body: "x" }, /member not found/],
    ["an empty update", "update_group", { group_id: GROUP_1 }, /nothing to change/],
    ["a member without tags", "add_member", { name: "Dewi" }, /pick at least one tag/],
  ])("returns %s to the model instead of asking the user", async (_label, tool, args, message) => {
    expect((await ask([[tool, args]])).confirmation).toBeUndefined()
    expect(toolResult().error).toMatch(message)
  })

  it("shows roster changes by name, even for members outside the scope", async () => {
    const { confirmation } = await ask([["update_group", { group_id: GROUP_1, member_ids: [MEMBER_B], location: "" }]])
    // The leader always stays on the roster, so only Citra leaves.
    expect(confirmation!.text).toBe("Update group Youth A\nRemove from group: Citra\nLocation: (cleared)")
    await agent.resolveConfirmation(writer, CHAT, confirmation!.id, true)
    expect(groups.update).toHaveBeenCalledWith(writer, GROUP_1, { memberIds: [MEMBER_B], location: "" })
  })

  it("passes each other write through to its service", async () => {
    const { confirmation } = await ask([
      ["add_member", { name: "Dewi", phone: "0812", tags: ["youth"] }],
      ["create_group", { name: "Youth C", leader_id: MEMBER_A, scope_tag: "youth", member_ids: [MEMBER_B] }],
      ["create_care_request", { member_id: MEMBER_A, type: "prayer", body: " Surgery ", due_at: "2026-11-20" }],
      ["add_note", { member_id: MEMBER_B, body: " Called him " }],
    ])
    expect(confirmation!.text).toContain("Members (2): Andi, Budi")
    expect((await agent.resolveConfirmation(writer, CHAT, confirmation!.id, true)).split("\n")).toEqual([
      "✅ Saved: Add member Dewi",
      "✅ Saved: Create group Youth C",
      "✅ Saved: Record prayer request for Andi",
      "✅ Saved: Save private note about Budi",
    ])
    expect(members.create).toHaveBeenCalledWith(writer, expect.objectContaining({ name: "Dewi", phone: "0812", tags: ["youth"], status: "active" }))
    expect(groups.create).toHaveBeenCalledWith(writer, expect.objectContaining({ leaderId: MEMBER_A, memberIds: [MEMBER_B] }))
    expect(care.create).toHaveBeenCalledWith(writer, { memberId: MEMBER_A, type: "prayer", body: "Surgery", dueAt: "2026-11-20" })
    expect(notes.create).toHaveBeenCalledWith(writer, MEMBER_B, "Called him", "telegram")
  })

  it("stages a repeated identical call once", async () => {
    const note: [string, unknown] = ["add_note", { member_id: MEMBER_A, body: "x" }]
    const { confirmation } = await ask([note, note])
    await agent.resolveConfirmation(writer, CHAT, confirmation!.id, true)
    expect(notes.create).toHaveBeenCalledTimes(1)
  })

  it("reports domain errors but hides unexpected ones", async () => {
    attendance.logSession.mockRejectedValueOnce(new BadRequestException("roster changed"))
    const a = await ask([["log_session", sessionArgs]])
    expect(await agent.resolveConfirmation(writer, CHAT, a.confirmation!.id, true)).toMatch(/Not saved: .* roster changed$/)

    const error = jest.spyOn((agent as any).logger, "error").mockImplementation()
    attendance.logSession.mockRejectedValueOnce(new Error("Failed query: insert into sessions"))
    const b = await ask([["log_session", sessionArgs]])
    expect(await agent.resolveConfirmation(writer, CHAT, b.confirmation!.id, true)).toMatch(/Something went wrong/)
    expect(error).toHaveBeenCalledWith(expect.stringContaining("Failed query"))
  })

  it("drops staged writes when the model fails before finishing", async () => {
    gateway.complete
      .mockResolvedValueOnce({
        ok: true,
        message: { role: "assistant", content: null, tool_calls: [{ id: "t", type: "function", function: { name: "log_session", arguments: JSON.stringify(sessionArgs) } }] },
      })
      .mockResolvedValueOnce({ ok: false, reason: "all_failed" })
    expect(await agent.processMessage(writer, CHAT, "x")).toEqual({ text: "Sorry, something went wrong. Please try again." })
  })

  it("tells the model the outcome and the new id in the next message", async () => {
    const { confirmation } = await ask([["add_member", { name: "Dewi", tags: ["youth"] }]])
    await agent.resolveConfirmation(writer, CHAT, confirmation!.id, true)
    gateway.complete.mockResolvedValueOnce({ ok: true, message: { role: "assistant", content: "ok" } })
    await agent.processMessage(writer, CHAT, "now add her to Youth A")
    const messages = gateway.complete.mock.calls.at(-1)[0].messages
    expect(messages.at(-2).content).toBe("Saved: Add member Dewi (id m-new)")
  })
})
