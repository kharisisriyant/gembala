import { z } from "zod"
import {
  careRequestCreateSchema,
  groupCreateSchema,
  groupUpdateSchema,
  memberCreateSchema,
  pastoralNoteBodySchema,
  sessionCreateSchema,
  type GroupSummaryResponse,
} from "@gembala/shared"

// The bot's write tools. A call is parsed into one of these, shown to the user
// as a preview, and only executed after they tap Confirm.
export type WriteAction =
  | { tool: "add_member"; input: z.output<typeof memberCreateSchema> }
  | { tool: "create_group"; input: z.output<typeof groupCreateSchema> }
  | { tool: "update_group"; groupId: string; input: z.output<typeof groupUpdateSchema> }
  | { tool: "log_session"; groupId: string; input: z.output<typeof sessionCreateSchema> }
  | { tool: "create_care_request"; input: z.output<typeof careRequestCreateSchema> }
  | { tool: "add_note"; memberId: string; body: string }

export const WRITE_TOOLS = [
  "add_member",
  "create_group",
  "update_group",
  "log_session",
  "create_care_request",
  "add_note",
] as const satisfies readonly WriteAction["tool"][]
export type WriteTool = (typeof WRITE_TOOLS)[number]

export const isWriteTool = (name: string): name is WriteTool => (WRITE_TOOLS as readonly string[]).includes(name)

// Validation failures go back to the model as a readable error string.
export function parseArgs<T extends z.ZodTypeAny>(schema: T, value: unknown): z.output<T> {
  const parsed = schema.safeParse(value)
  if (parsed.success) return parsed.data
  const issues = parsed.error.issues.map((i) => `${i.path.join(".") || "arguments"}: ${i.message}`)
  throw new Error(`invalid arguments: ${issues.join("; ")}`)
}

const groupIdArgsSchema = z.object({ group_id: z.string().uuid() })
const noteArgsSchema = pastoralNoteBodySchema.extend({ member_id: z.string().uuid() })

export function parseWriteAction(tool: WriteTool, args: Record<string, unknown>): WriteAction {
  switch (tool) {
    case "add_member":
      return {
        tool,
        input: parseArgs(memberCreateSchema, {
          name: args.name,
          email: args.email ?? "",
          phone: args.phone ?? "",
          tags: args.tags ?? [],
          status: args.status ?? "active",
          address: "",
          occupation: "",
          notes: "",
          photoUrl: "",
        }),
      }
    case "create_group":
      return {
        tool,
        input: parseArgs(groupCreateSchema, {
          name: args.name,
          leaderId: args.leader_id,
          scopeTag: args.scope_tag,
          memberIds: args.member_ids ?? [],
          schedule: args.schedule ?? "",
          location: args.location ?? "",
        }),
      }
    case "update_group": {
      const input = parseArgs(groupUpdateSchema, {
        ...(args.name !== undefined ? { name: args.name } : {}),
        ...(args.leader_id !== undefined ? { leaderId: args.leader_id } : {}),
        ...(args.scope_tag !== undefined ? { scopeTag: args.scope_tag } : {}),
        ...(args.member_ids !== undefined ? { memberIds: args.member_ids } : {}),
        ...(args.schedule !== undefined ? { schedule: args.schedule } : {}),
        ...(args.location !== undefined ? { location: args.location } : {}),
      })
      if (Object.keys(input).length === 0) throw new Error("invalid arguments: nothing to change")
      return { tool, groupId: parseArgs(groupIdArgsSchema, args).group_id, input }
    }
    case "log_session": {
      const excused = Array.isArray(args.excused) ? (args.excused as Record<string, unknown>[]) : []
      return {
        tool,
        groupId: parseArgs(groupIdArgsSchema, args).group_id,
        input: parseArgs(sessionCreateSchema, {
          date: args.date,
          topic: args.topic ?? "",
          presentIds: args.present_member_ids ?? [],
          excused: excused.map((e) => ({ memberId: e?.member_id, reason: e?.reason ?? "" })),
          prayerNotes: "",
        }),
      }
    }
    case "create_care_request":
      return {
        tool,
        input: parseArgs(careRequestCreateSchema, {
          memberId: args.member_id,
          type: args.type,
          body: args.body,
          ...(args.due_at ? { dueAt: args.due_at } : {}),
        }),
      }
    case "add_note": {
      const { member_id, body } = parseArgs(noteArgsSchema, args)
      return { tool, memberId: member_id, body }
    }
  }
}

// What the caller can see, used to turn ids into names.
export type Directory = { members: { id: string; name: string }[]; groups: GroupSummaryResponse[] }

// Plain-text preview built from the parsed action, never from the model's own
// words, so what the user confirms is exactly what will be saved. Throws when
// an id doesn't resolve: the user must not confirm something we can't name.
export function describeAction(action: WriteAction, directory: Directory): string {
  const memberNames = new Map(directory.members.map((m) => [m.id, m.name]))
  const memberName = (id: string) => required(memberNames.get(id), `member not found: ${id}`)
  const findGroup = (id: string) => required(directory.groups.find((g) => g.id === id), `group not found: ${id}`)

  switch (action.tool) {
    case "add_member": {
      const { input } = action
      return lines(
        `Add member ${input.name}`,
        ["Email", input.email],
        ["Phone", input.phone],
        ["Tags", input.tags.join(", ")],
        ["Status", input.status],
      )
    }
    case "create_group": {
      const { input } = action
      const roster = [...new Set([input.leaderId, ...input.memberIds])]
      return lines(
        `Create group ${input.name}`,
        ["Leader", memberName(input.leaderId)],
        ["Scope tag", input.scopeTag],
        [`Members (${roster.length})`, roster.map(memberName).join(", ")],
        ["Schedule", input.schedule],
        ["Location", input.location],
      )
    }
    case "update_group": {
      const { input } = action
      const group = findGroup(action.groupId)
      // The roster may hold people outside the caller's tag scope; list_groups shows them too.
      const current = new Map(group.members.map((m) => [m.id, m.name]))
      const nameOf = (id: string) => current.get(id) ?? memberName(id)
      const leaderId = input.leaderId ?? group.leader?.id
      const next = new Set([...(input.memberIds ?? current.keys()), ...(leaderId ? [leaderId] : [])])
      const added = [...next].filter((id) => !current.has(id))
      const removed = [...current.keys()].filter((id) => !next.has(id))
      const cleared = (value: string | undefined) => (value === "" ? "(cleared)" : value)
      return lines(
        `Update group ${group.name}`,
        ["New name", input.name],
        ["New leader", input.leaderId && nameOf(input.leaderId)],
        ["New scope tag", input.scopeTag],
        ["Add to group", added.map(nameOf).join(", ")],
        ["Remove from group", removed.map(nameOf).join(", ")],
        ["Schedule", cleared(input.schedule)],
        ["Location", cleared(input.location)],
      )
    }
    case "log_session": {
      const { input } = action
      const group = findGroup(action.groupId)
      const roster = new Map(group.members.map((m) => [m.id, m.name]))
      const nameOf = (id: string) => required(roster.get(id), `not on the group's roster: ${id}`)
      const marked = new Set([...input.presentIds, ...input.excused.map((e) => e.memberId)])
      if (marked.size !== input.presentIds.length + input.excused.length) {
        throw new Error("each member can only be listed once, as present or excused")
      }
      const absent = group.members.filter((m) => !marked.has(m.id)).map((m) => m.name)
      const list = (names: string[]) => names.join(", ") || "-"
      return lines(
        `Log session for ${group.name}`,
        ["Date", input.date],
        ["Topic", input.topic],
        [`Present (${input.presentIds.length})`, list(input.presentIds.map(nameOf))],
        [
          `Excused (${input.excused.length})`,
          list(input.excused.map((e) => nameOf(e.memberId) + (e.reason ? ` (${e.reason})` : ""))),
        ],
        [`Absent (${absent.length})`, list(absent)],
      )
    }
    case "create_care_request": {
      const { input } = action
      return lines(
        `Record ${input.type} request for ${memberName(input.memberId)}`,
        ["Request", input.body],
        ["Due", input.dueAt ?? "in 7 days"],
      )
    }
    case "add_note":
      return lines(`Save private note about ${memberName(action.memberId)}`, ["Note", action.body])
  }
}

function required<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw new Error(message)
  return value
}

function lines(title: string, ...fields: [string, string | undefined][]): string {
  return [title, ...fields.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`)].join("\n")
}
