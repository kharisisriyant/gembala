import { ForbiddenException, HttpException, Injectable, Logger } from "@nestjs/common"
import { ModuleRef } from "@nestjs/core"
import { randomBytes } from "node:crypto"
import { z } from "zod"
import {
  APP_TIME_ZONE,
  careRequestStatusSchema,
  careRequestTypeSchema,
  permissionKey,
  todayInZone,
  type CareRequestResponse,
  type PermissionAction,
  type PermissionResource,
  type SessionResponse,
} from "@gembala/shared"
import type { AuthContext } from "../authz/auth-context"
import { ScopeService } from "../authz/scope.service"
import { MembersService } from "../members/members.service"
import { GroupsService } from "../groups/groups.service"
import { AttendanceService } from "../groups/attendance.service"
import { CareRequestsService } from "../care-requests/care-requests.service"
import { PastoralNotesService } from "../pastoral-notes/pastoral-notes.service"
import { ABSENCE_THRESHOLD, absenceItems, birthdaysWithin } from "../attention/attention"
import { LlmGateway } from "../llm/llm-gateway"
import type { ChatMessage } from "../llm/llm.types"
import { describeAction, isWriteTool, parseArgs, parseWriteAction, type WriteAction } from "./telegram-actions"
import { TELEGRAM_TOOLS } from "./telegram-tools"

const HISTORY_LIMIT = 20 // last 10 user/assistant turns
const MAX_TOOL_ROUNDS = 6
const PENDING_TTL_MS = 10 * 60 * 1000

const BIRTHDAY_DEFAULT_DAYS = 7
const BIRTHDAY_MAX_DAYS = 60
const CARE_LIST_LIMIT = 30
const CARE_BODY_PREVIEW = 280

const SYSTEM_PROMPT = `You are gembala's assistant for church leaders, reachable via Telegram. You can:
- Look up members and small groups (scoped to the caller's access)
- Add a new member
- List a group's past sessions
- Log a new session with who was present, who was excused (with a reason) and, implicitly, who was absent
- Create a new small group
- Update an existing small group (name, leader, scope tag, roster, schedule, location)
- Report who needs follow-up for missing 2+ sessions in a row (get_absence_report)
- List upcoming birthdays (get_birthdays)
- List prayer and care requests, and record a new one for a member
- Save a private pastoral note about a member (add_note); only the leader and church admins can read it

add_member, log_session, create_group, update_group, create_care_request and add_note do not save anything by themselves: each call shows the user a preview with Confirm and Cancel buttons, and it is saved only when they tap Confirm.
Call them as soon as you have the details; don't ask for confirmation in text first. Afterwards reply with one short sentence asking the user to check the preview, and never say it is saved.
If the user confirms by typing instead, ask them to tap Confirm. If they want changes, call the tool again with everything corrected: a new preview replaces the old one.
If a step needs the id of something not saved yet, wait until the user has confirmed it.
When logging a session, a member the leader says was "izin", sick or away for a reason is excused (put the reason in excused), not absent.
If a tool returns an error saying a permission is missing, tell the user their role doesn't allow that.
For ambiguous member or group names, list the matches and ask which one.
Respond concisely. The user is a church leader messaging from Telegram.`

// The model has no clock: without this it guesses what "today" or "last Friday" is.
export function systemPrompt(now: Date = new Date()): string {
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: APP_TIME_ZONE, weekday: "long" }).format(now)
  return `${SYSTEM_PROMPT}
Today is ${weekday}, ${todayInZone(now)} (${APP_TIME_ZONE}). Work out relative dates like "today", "kemarin" or "last Friday" from this.`
}

// Permission each tool needs: the same one its HTTP route requires. A tool
// missing from this table is refused, so a new tool can't skip the check.
const TOOL_PERMISSIONS: Record<string, [PermissionResource, PermissionAction] | undefined> = {
  list_members: ["members", "read"],
  get_member: ["members", "read"],
  add_member: ["members", "create"],
  list_groups: ["groups", "read"],
  list_sessions: ["groups", "read"],
  create_group: ["groups", "create"],
  update_group: ["groups", "update"],
  log_session: ["groups", "update"],
  get_absence_report: ["groups", "read"],
  get_birthdays: ["members", "read"],
  list_care_requests: ["care_requests", "read"],
  create_care_request: ["care_requests", "create"],
  add_note: ["members", "update"],
}

const NOT_CONFIGURED_REPLY = "The AI assistant isn't configured yet."
const FAILED_REPLY = "Sorry, something went wrong. Please try again."

const EXPIRED_REPLY = "That request has expired or was replaced. Nothing was saved. Please ask me again."
const CANCELLED_REPLY = "Cancelled. Nothing was saved."

export type AgentReply = { text: string; confirmation?: { id: string; text: string } }
type StagedAction = { action: WriteAction; preview: string }
type PendingConfirmation = { id: string; userId: string; orgId: string; expiresAt: number; staged: StagedAction[] }

type ChatTurn = { role: "user" | "assistant"; content: string }

@Injectable()
export class TelegramAgentService {
  private readonly logger = new Logger("TelegramAgent")
  private readonly history = new Map<string, ChatTurn[]>()
  // At most one per chat. Kept in memory like the history: after a restart the
  // buttons answer "expired" and nothing is written.
  private readonly pending = new Map<string, PendingConfirmation>()

  constructor(
    private readonly llm: LlmGateway,
    private readonly members: MembersService,
    private readonly groups: GroupsService,
    private readonly attendance: AttendanceService,
    private readonly scope: ScopeService,
    private readonly pastoralNotes: PastoralNotesService,
    // CareRequestsService is resolved lazily: CareRequestsModule -> NotificationsModule
    // -> TelegramModule is already an import chain, so importing it here would be a cycle.
    private readonly moduleRef: ModuleRef,
  ) {}

  async processMessage(auth: AuthContext, chatId: string, userText: string): Promise<AgentReply> {
    const history = this.history.get(chatId) ?? []
    const messages: ChatMessage[] = [
      { role: "system", content: systemPrompt() },
      ...history.map((h): ChatMessage => ({ role: h.role, content: h.content })),
      { role: "user", content: userText },
    ]

    let reply = "Sorry, I couldn't process that."
    let finished = false
    const staged: StagedAction[] = []

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const result = await this.llm.complete(
        { messages, tools: TELEGRAM_TOOLS },
        { orgId: auth.orgId, userId: auth.userId, feature: "telegram" },
      )
      if (!result.ok) return { text: result.reason === "not_configured" ? NOT_CONFIGURED_REPLY : FAILED_REPLY }
      const { message } = result

      if (!message.tool_calls || message.tool_calls.length === 0) {
        reply = message.content || (staged.length > 0 ? "Please check the details below." : reply)
        finished = true
        break
      }

      messages.push({ role: "assistant", content: message.content, tool_calls: message.tool_calls })

      for (const call of message.tool_calls) {
        const { name, arguments: args } = call.function
        const result = isWriteTool(name) ? await this.stageWrite(auth, name, args, staged) : await this.dispatchTool(auth, name, args)
        messages.push({ role: "tool", tool_call_id: call.id, content: result })
      }
    }

    // Drop staged writes if the model never finished its turn.
    const confirmation = finished && staged.length > 0 ? this.openConfirmation(auth, chatId, staged) : undefined
    this.remember(chatId, userText, confirmation ? `${reply}\n\n${confirmation.text}` : reply)
    return confirmation ? { text: reply, confirmation } : { text: reply }
  }

  // Runs or drops what the user was shown. The entry is removed before the first
  // await, so a double tap or a webhook retry can't save twice.
  async resolveConfirmation(auth: AuthContext, chatId: string, id: string, confirmed: boolean): Promise<string> {
    const pending = this.pending.get(chatId)
    if (!pending || pending.id !== id) return EXPIRED_REPLY
    this.pending.delete(chatId)
    if (pending.expiresAt <= Date.now() || pending.userId !== auth.userId || pending.orgId !== auth.orgId) return EXPIRED_REPLY

    if (!confirmed) {
      this.remember(chatId, "[tapped Cancel]", CANCELLED_REPLY)
      return CANCELLED_REPLY
    }

    const shown: string[] = []
    const remembered: string[] = []
    for (const { action, preview } of pending.staged) {
      const title = preview.split("\n", 1)[0]
      try {
        // Permissions are checked again: they may have changed since the preview.
        this.requireToolPermission(auth, action.tool)
        const saved = await this.executeWrite(auth, action)
        shown.push(`✅ Saved: ${title}`)
        // The id lets the model refer to the new record in the next message.
        remembered.push(`Saved: ${title} (id ${saved.id})`)
      } catch (err) {
        // Domain errors are written for users; anything else (e.g. a database error) is only logged.
        const expected = err instanceof HttpException
        if (!expected) this.logger.error(`${action.tool} failed: ${errorMessage(err)}`)
        const line = `⚠️ Not saved: ${title}. ${expected ? err.message : "Something went wrong, please try again."}`
        shown.push(line)
        remembered.push(line)
      }
    }
    this.remember(chatId, "[tapped Confirm]", remembered.join("\n"))
    return shown.join("\n")
  }

  private openConfirmation(auth: AuthContext, chatId: string, staged: StagedAction[]): { id: string; text: string } {
    const id = randomBytes(8).toString("hex")
    this.pending.set(chatId, { id, userId: auth.userId, orgId: auth.orgId, expiresAt: Date.now() + PENDING_TTL_MS, staged })
    return { id, text: staged.map((s) => s.preview).join("\n\n") }
  }

  private remember(chatId: string, userText: string, reply: string): void {
    const history = this.history.get(chatId) ?? []
    history.push({ role: "user", content: userText }, { role: "assistant", content: reply })
    if (history.length > HISTORY_LIMIT) history.splice(0, history.length - HISTORY_LIMIT)
    this.history.set(chatId, history)
  }

  // Validates a write and adds its preview; nothing is saved here.
  private async stageWrite(auth: AuthContext, name: WriteAction["tool"], argsJson: string, staged: StagedAction[]): Promise<string> {
    try {
      this.requireToolPermission(auth, name)
      const action = parseWriteAction(name, JSON.parse(argsJson || "{}"))
      const preview = describeAction(action, {
        members: await this.visibleMembers(auth),
        groups: action.tool === "update_group" || action.tool === "log_session" ? await this.groups.list(auth) : [],
      })
      // The model may repeat a call; the user should still save it once.
      if (!staged.some((s) => JSON.stringify(s.action) === JSON.stringify(action))) staged.push({ action, preview })
      return JSON.stringify({ status: "awaiting_confirmation", saved: false, preview })
    } catch (err) {
      return JSON.stringify({ error: errorMessage(err) })
    }
  }

  private async executeWrite(auth: AuthContext, action: WriteAction): Promise<{ id: string }> {
    switch (action.tool) {
      case "add_member":
        return this.members.create(auth, action.input)
      case "create_group":
        return this.groups.create(auth, action.input)
      case "update_group":
        return this.groups.update(auth, action.groupId, action.input)
      case "log_session":
        return this.attendance.logSession(auth, action.groupId, action.input)
      case "create_care_request":
        return this.careRequests.create(auth, action.input)
      case "add_note":
        // The service enforces tag scope and body length.
        return this.pastoralNotes.create(auth, action.memberId, action.body, "telegram")
    }
  }

  private async visibleMembers(auth: AuthContext) {
    const scope = await this.scope.expandedScope(auth)
    return (await this.members.orgMembersWithTags(auth.orgId)).filter((m) => this.scope.memberVisible(scope, m.tags))
  }

  private get careRequests(): CareRequestsService {
    return this.moduleRef.get(CareRequestsService, { strict: false })
  }

  // Same rule as PermissionsGuard on the HTTP routes these tools mirror.
  private requireToolPermission(auth: AuthContext, tool: string): void {
    const required = Object.hasOwn(TOOL_PERMISSIONS, tool) ? TOOL_PERMISSIONS[tool] : undefined
    if (!required) throw new ForbiddenException(`Unknown tool ${tool}`)
    const key = permissionKey(...required)
    if (!auth.isSystemAdmin && !auth.permissions.has(key)) {
      throw new ForbiddenException(`missing permission: ${key}`)
    }
  }

  // Read tools only: writes go through stageWrite and resolveConfirmation.
  // Exposed for unit tests.
  async dispatchTool(auth: AuthContext, name: string, argsJson: string): Promise<string> {
    try {
      this.requireToolPermission(auth, name)
      const args = JSON.parse(argsJson || "{}") as Record<string, unknown>
      switch (name) {
        case "list_members":
          return JSON.stringify(
            await this.members.list(auth, args.q as string | undefined, args.tag as string | undefined),
          )
        case "get_member": {
          const nameOrId = (args.name_or_id as string) ?? ""
          if (/^[0-9a-f-]{36}$/i.test(nameOrId)) {
            return JSON.stringify(await this.members.detail(auth, nameOrId))
          }
          return JSON.stringify(await this.members.list(auth, nameOrId))
        }
        case "list_groups":
          return JSON.stringify(await this.groups.list(auth))
        case "list_sessions": {
          const groupId = args.group_id as string
          await this.groups.requireVisibleGroup(auth, groupId)
          return JSON.stringify(await this.groups.sessionsForGroup(groupId))
        }
        case "get_absence_report":
          return JSON.stringify(await this.absenceReport(auth, args.group_id as string | undefined))
        case "get_birthdays":
          return JSON.stringify(await this.birthdays(auth, clampDays(args.days)))
        case "list_care_requests": {
          const filters = parseArgs(careListArgsSchema, args)
          const rows = await this.careRequests.list(auth, {
            ...(filters.status !== "all" ? { status: filters.status } : {}),
            ...(filters.type ? { type: filters.type } : {}),
            ...(filters.member_id ? { memberId: filters.member_id } : {}),
            ...(filters.assigned_to_me ? { assignedToUserId: "me" } : {}),
            ...(filters.overdue_only ? { overdue: true } : {}),
          })
          return JSON.stringify({
            total: rows.length,
            shown: Math.min(rows.length, CARE_LIST_LIMIT),
            requests: rows.slice(0, CARE_LIST_LIMIT).map(careSummary),
          })
        }
        default:
          return JSON.stringify({ error: `Unknown tool ${name}` })
      }
    } catch (err) {
      return JSON.stringify({ error: errorMessage(err) })
    }
  }

  // Mirrors DashboardService.summary's attendanceAlerts inputs (visible members,
  // visible groups, every session) and the shared `absenceItems` rule, so the
  // bot and the dashboard always flag the same people.
  private async absenceReport(auth: AuthContext, groupId?: string) {
    if (groupId) await this.groups.requireVisibleGroup(auth, groupId)
    const visibleIds = new Set((await this.visibleMembers(auth)).map((m) => m.id))
    const groups = (await this.groups.list(auth)).filter((g) => !groupId || g.id === groupId)
    const sessionsByGroup = new Map<string, SessionResponse[]>(
      await Promise.all(groups.map(async (g) => [g.id, await this.groups.sessionsForGroup(g.id)] as const)),
    )
    const members = absenceItems(groups, sessionsByGroup, visibleIds)
      .sort((a, b) => b.missed - a.missed || a.name.localeCompare(b.name))
      .map((i) => ({
        memberId: i.memberId,
        name: i.name,
        groupId: i.groupId,
        groupName: i.groupName,
        missedSessions: i.missed,
        lastSeen: i.lastSeen,
      }))
    return { threshold: ABSENCE_THRESHOLD, count: members.length, members }
  }

  // Same source and rule as the dashboard's upcoming birthdays.
  private async birthdays(auth: AuthContext, days: number) {
    const visible = await this.visibleMembers(auth)
    const today = todayInZone()
    return {
      today,
      days,
      birthdays: birthdaysWithin(visible, today, days).map((b) => ({
        memberId: b.memberId,
        name: b.name,
        date: b.date,
        dateOfBirth: b.dateOfBirth,
        daysUntil: b.daysUntil,
      })),
    }
  }
}

const careListArgsSchema = z.object({
  status: z.union([careRequestStatusSchema, z.literal("all")]).default("open"),
  type: careRequestTypeSchema.optional(),
  member_id: z.string().uuid().optional(),
  assigned_to_me: z.boolean().optional(),
  overdue_only: z.boolean().optional(),
})

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : String(err))

export function clampDays(value: unknown): number {
  const n = typeof value === "string" ? Number(value) : value
  if (typeof n !== "number" || !Number.isFinite(n)) return BIRTHDAY_DEFAULT_DAYS
  return Math.min(BIRTHDAY_MAX_DAYS, Math.max(1, Math.round(n)))
}

function careSummary(r: CareRequestResponse) {
  return {
    id: r.id,
    memberId: r.memberId,
    memberName: r.memberName,
    type: r.type,
    status: r.status,
    summary: r.body.length > CARE_BODY_PREVIEW ? `${r.body.slice(0, CARE_BODY_PREVIEW)}…` : r.body,
    owner: r.assignedTo?.name ?? null,
    dueAt: r.dueAt,
    overdue: r.overdue,
    createdAt: r.createdAt.slice(0, 10),
  }
}
