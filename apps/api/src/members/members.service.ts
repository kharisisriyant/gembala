import { Injectable, NotFoundException } from "@nestjs/common"
import type {
  MemberCreateInput,
  MemberDetailResponse,
  MemberImportResult,
  MemberResponse,
  MemberUpdateInput,
} from "@gembala/shared"
import { InjectDb, type Db } from "../db/drizzle.module"
import { ScopeService } from "../authz/scope.service"
import type { AuthContext } from "../authz/auth-context"
import { TagsService } from "../tags/tags.service"
import { MembersRepository, type MemberPatch, type MemberRow } from "./members.repository"

function toResponse(row: MemberRow, tags: string[]): MemberResponse {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    status: row.status,
    joinedAt: row.joinedAt,
    dateOfBirth: row.dateOfBirth,
    gender: row.gender,
    maritalStatus: row.maritalStatus,
    address: row.address,
    occupation: row.occupation,
    notes: row.notes,
    photoUrl: row.photoUrl,
    baptismStatus: row.baptismStatus,
    baptismDate: row.baptismDate,
    tags: [...tags].sort(),
  }
}

@Injectable()
export class MembersService {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly members: MembersRepository,
    private readonly scope: ScopeService,
    private readonly tags: TagsService,
  ) {}

  // All org members with their tag names attached — list reads build on this and
  // then applies the caller's scope filter in memory (org sizes are
  // small; this matches the prototype's semantics exactly).
  async orgMembersWithTags(orgId: string): Promise<MemberResponse[]> {
    const memberRows = await this.members.listByOrg(orgId)
    const tagRows = await this.members.tagsByOrg(orgId)

    const tagsByMember = new Map<string, string[]>()
    for (const r of tagRows) {
      const list = tagsByMember.get(r.memberId) ?? []
      list.push(r.name)
      tagsByMember.set(r.memberId, list)
    }

    return memberRows.map((m) => toResponse(m, tagsByMember.get(m.id) ?? []))
  }

  async list(auth: AuthContext, search?: string, tag?: string): Promise<MemberResponse[]> {
    const scope = await this.scope.expandedScope(auth)
    let visible = (await this.orgMembersWithTags(auth.orgId)).filter((m) =>
      this.scope.memberVisible(scope, m.tags),
    )

    if (search) {
      const q = search.toLowerCase()
      visible = visible.filter(
        (m) => m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q),
      )
    }
    if (tag) visible = visible.filter((m) => m.tags.includes(tag))

    return visible.sort((a, b) => a.name.localeCompare(b.name))
  }

  async detail(auth: AuthContext, id: string): Promise<MemberDetailResponse> {
    const scope = await this.scope.expandedScope(auth)
    const row = await this.members.findById(auth.orgId, id)
    const tagNames = row ? await this.members.tagNamesByMemberId(id) : []
    // 404 both for unknown ids and out-of-scope members (don't leak existence)
    if (!row || !this.scope.memberVisible(scope, tagNames)) {
      throw new NotFoundException("member not found")
    }

    const groupRows = await this.members.groupsByMemberId(id)

    return { ...toResponse(row, tagNames), groups: groupRows }
  }

  async create(auth: AuthContext, input: MemberCreateInput): Promise<MemberResponse> {
    const scope = await this.scope.expandedScope(auth)
    this.scope.assertCanWriteMemberTags(scope, input.tags)
    const tagIdsByName = await this.tags.resolveTagIds(auth.orgId, input.tags)

    const created = await this.db.transaction(async (tx) => {
      const row = await this.members.insert(
        {
          orgId: auth.orgId,
          name: input.name,
          email: input.email,
          phone: input.phone,
          status: input.status,
          joinedAt: input.joinedAt ?? new Date().toISOString().slice(0, 10),
          dateOfBirth: input.dateOfBirth,
          gender: input.gender,
          maritalStatus: input.maritalStatus,
          address: input.address,
          occupation: input.occupation,
          notes: input.notes,
          photoUrl: input.photoUrl,
          baptismStatus: input.baptismStatus,
          baptismDate: input.baptismDate,
        },
        tx,
      )
      await this.members.insertTags(
        row.id,
        input.tags.map((name) => tagIdsByName.get(name)!),
        tx,
      )
      return row
    })

    return toResponse(created, input.tags)
  }

  // Best-effort bulk create for CSV import: each row is independent, so one
  // bad row (unknown tag, out-of-scope tags, ...) doesn't block the rest.
  async importMany(auth: AuthContext, inputs: MemberCreateInput[]): Promise<MemberImportResult> {
    const created: MemberResponse[] = []
    const errors: { row: number; name: string; message: string }[] = []

    for (let i = 0; i < inputs.length; i++) {
      try {
        created.push(await this.create(auth, inputs[i]))
      } catch (err) {
        errors.push({
          row: i,
          name: inputs[i].name,
          message: err instanceof Error ? err.message : "unknown error",
        })
      }
    }

    return { created, errors }
  }

  async update(auth: AuthContext, id: string, input: MemberUpdateInput): Promise<MemberResponse> {
    // reuse detail() for the existence + scope check
    const existing = await this.detail(auth, id)

    if (input.tags) {
      const scope = await this.scope.expandedScope(auth)
      this.scope.assertCanWriteMemberTags(scope, input.tags)
    }

    await this.db.transaction(async (tx) => {
      const patch: MemberPatch = {}
      if (input.name !== undefined) patch.name = input.name
      if (input.email !== undefined) patch.email = input.email
      if (input.phone !== undefined) patch.phone = input.phone
      if (input.status !== undefined) patch.status = input.status
      if (input.joinedAt !== undefined) patch.joinedAt = input.joinedAt
      if (input.dateOfBirth !== undefined) patch.dateOfBirth = input.dateOfBirth
      if (input.gender !== undefined) patch.gender = input.gender
      if (input.maritalStatus !== undefined) patch.maritalStatus = input.maritalStatus
      if (input.address !== undefined) patch.address = input.address
      if (input.occupation !== undefined) patch.occupation = input.occupation
      if (input.notes !== undefined) patch.notes = input.notes
      if (input.photoUrl !== undefined) patch.photoUrl = input.photoUrl
      if (input.baptismStatus !== undefined) patch.baptismStatus = input.baptismStatus
      if (input.baptismDate !== undefined) patch.baptismDate = input.baptismDate
      await this.members.update(auth.orgId, id, patch, tx)

      if (input.tags) {
        const tagIdsByName = await this.tags.resolveTagIds(auth.orgId, input.tags)
        await this.members.replaceTags(
          id,
          input.tags.map((name) => tagIdsByName.get(name)!),
          tx,
        )
      }
    })

    return {
      ...existing,
      ...("name" in input ? { name: input.name! } : {}),
      ...("email" in input ? { email: input.email! } : {}),
      ...("phone" in input ? { phone: input.phone! } : {}),
      ...("status" in input ? { status: input.status! } : {}),
      ...("joinedAt" in input ? { joinedAt: input.joinedAt! } : {}),
      ...("dateOfBirth" in input ? { dateOfBirth: input.dateOfBirth ?? null } : {}),
      ...("gender" in input ? { gender: input.gender ?? null } : {}),
      ...("maritalStatus" in input ? { maritalStatus: input.maritalStatus ?? null } : {}),
      ...("address" in input ? { address: input.address! } : {}),
      ...("occupation" in input ? { occupation: input.occupation! } : {}),
      ...("notes" in input ? { notes: input.notes! } : {}),
      ...("photoUrl" in input ? { photoUrl: input.photoUrl! } : {}),
      ...("baptismStatus" in input ? { baptismStatus: input.baptismStatus ?? null } : {}),
      ...("baptismDate" in input ? { baptismDate: input.baptismDate ?? null } : {}),
      tags: input.tags ? [...input.tags].sort() : existing.tags,
    }
  }
}
