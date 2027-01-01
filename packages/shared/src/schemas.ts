import { z } from "zod"

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

export const tagNameSchema = z
  .string()
  .min(1)
  .max(50)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "must be a lowercase slug (a-z, 0-9, hyphens)")

export const memberStatusSchema = z.enum(["active", "newcomer", "inactive", "moved"])
export type MemberStatus = z.infer<typeof memberStatusSchema>

export const memberGenderSchema = z.enum(["male", "female"])
export type MemberGender = z.infer<typeof memberGenderSchema>

export const memberMaritalStatusSchema = z.enum(["single", "married", "widowed", "divorced"])
export type MemberMaritalStatus = z.infer<typeof memberMaritalStatusSchema>

export const memberBaptismStatusSchema = z.enum(["not_baptized", "baptized"])
export type MemberBaptismStatus = z.infer<typeof memberBaptismStatusSchema>

export const permissionResourceSchema = z.enum([
  "members",
  "groups",
  "households",
  "tags",
  "invites",
  "rooms",
  "assets",
  "bookings",
  "events",
  "scheduling",
  "care_requests",
  "journey",
  "courses",
])
export type PermissionResource = z.infer<typeof permissionResourceSchema>

export const permissionActionSchema = z.enum(["create", "read", "update", "delete"])
export type PermissionAction = z.infer<typeof permissionActionSchema>

export function permissionKey(resource: PermissionResource, action: PermissionAction): string {
  return `${resource}:${action}`
}

export const ALL_PERMISSIONS: string[] = permissionResourceSchema.options.flatMap((resource) =>
  permissionActionSchema.options.map((action) => permissionKey(resource, action)),
)

export const memberRelationTypeSchema = z.enum([
  "spouse",
  "parent_of",
  "sibling_of",
  "guardian_of",
  "grandparent_of",
  "other",
])
export type MemberRelationType = z.infer<typeof memberRelationTypeSchema>

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be an ISO date (YYYY-MM-DD)")
const password = z.string().min(8, "password must be at least 8 characters").max(128)

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export const registerSchema = z.object({
  token: z.string().min(1).max(256),
  name: z.string().min(1).max(100),
  email: z.string().email().max(255),
  password,
  organizationName: z.string().min(1).max(100),
})
export type RegisterInput = z.infer<typeof registerSchema>

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})
export type LoginInput = z.infer<typeof loginSchema>

// The web app sends its UI language so the email matches what the user sees.
export const forgotPasswordSchema = z.object({
  email: z.string().email(),
  locale: z.enum(["en", "id"]).default("id"),
})
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  password,
})
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>

export const acceptInviteSchema = z.object({
  token: z.string().min(1),
  name: z.string().min(1).max(100),
  password,
})
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>

export const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(100),
})
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>

// UI and email language. Stored in user_settings.locale; drives notifications,
// digest and transactional emails.
export const localeSchema = z.enum(["en", "id"])
export type Locale = z.infer<typeof localeSchema>

export const updateLocaleSchema = z.object({
  locale: localeSchema,
})
export type UpdateLocaleInput = z.infer<typeof updateLocaleSchema>

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: password,
})
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>

export type MeResponse = {
  user: { id: string; name: string; email: string }
  org: { id: string; name: string }
  roles: { id: string; name: string }[]
  isSystemAdmin: boolean
  isPlatformAdmin: boolean
  // full resolved "resource:action" set; irrelevant (and empty) when isSystemAdmin is true
  permissions: string[]
  // null = full access (isSystemAdmin), mirrors the prototype's Viewer.scopeTags
  scopeTags: string[] | null
}

export type AuthResponse = {
  accessToken: string
  me: MeResponse
}

export type CsrfResponse = { csrfToken: string }

// ---------------------------------------------------------------------------
// Roles
// ---------------------------------------------------------------------------

export const roleCreateSchema = z.object({
  name: z.string().min(1).max(60),
  description: z.string().max(300).or(z.literal("")),
  permissions: z
    .array(z.string())
    .refine((perms) => perms.every((p) => (ALL_PERMISSIONS as string[]).includes(p)), {
      message: "invalid permission key",
    }),
})
export type RoleCreateInput = z.infer<typeof roleCreateSchema>

export const roleUpdateSchema = roleCreateSchema.partial()
export type RoleUpdateInput = z.infer<typeof roleUpdateSchema>

export type RoleResponse = {
  id: string
  name: string
  description: string
  isSystemAdmin: boolean
  permissions: string[]
  memberCount: number
}

export const membershipRoleAssignSchema = z.object({
  roleIds: z.array(z.string().uuid()),
})
export type MembershipRoleAssignInput = z.infer<typeof membershipRoleAssignSchema>

export type TeamMemberResponse = {
  membershipId: string
  user: { id: string; name: string; email: string }
  roles: { id: string; name: string }[]
  scopeTags: string[] | null
}

// ---------------------------------------------------------------------------
// Tags
// ---------------------------------------------------------------------------

export const tagCreateSchema = z.object({
  name: tagNameSchema,
  parent: tagNameSchema.nullable(),
  description: z.string().max(500).optional(),
})
export type TagCreateInput = z.infer<typeof tagCreateSchema>

export const tagUpdateSchema = z.object({
  parent: tagNameSchema.nullable().optional(),
  description: z.string().max(500).nullable().optional(),
})
export type TagUpdateInput = z.infer<typeof tagUpdateSchema>

export type TagResponse = {
  name: string
  parent: string | null
  description?: string
  directCount: number
  subtreeCount: number
}

// ---------------------------------------------------------------------------
// Members
// ---------------------------------------------------------------------------

export const memberCreateSchema = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email().max(255).or(z.literal("")),
  phone: z.string().max(50).or(z.literal("")),
  tags: z.array(tagNameSchema).min(1, "pick at least one tag"),
  status: memberStatusSchema.default("active"),
  joinedAt: isoDate.optional(),
  dateOfBirth: isoDate.optional(),
  gender: memberGenderSchema.optional(),
  maritalStatus: memberMaritalStatusSchema.optional(),
  address: z.string().max(500).or(z.literal("")),
  occupation: z.string().max(200).or(z.literal("")),
  notes: z.string().max(2000).or(z.literal("")),
  photoUrl: z.string().max(2000).or(z.literal("")),
  baptismStatus: memberBaptismStatusSchema.optional(),
  baptismDate: isoDate.optional(),
})
export type MemberCreateInput = z.infer<typeof memberCreateSchema>

export const memberUpdateSchema = memberCreateSchema.partial()
export type MemberUpdateInput = z.infer<typeof memberUpdateSchema>

export const memberImportSchema = z.object({
  members: z.array(memberCreateSchema).min(1).max(500),
})
export type MemberImportInput = z.infer<typeof memberImportSchema>

export type MemberImportResult = {
  created: MemberResponse[]
  errors: { row: number; name: string; message: string }[]
}

export type MemberResponse = {
  id: string
  name: string
  email: string
  phone: string
  tags: string[]
  status: MemberStatus
  joinedAt: string
  dateOfBirth: string | null
  gender: MemberGender | null
  maritalStatus: MemberMaritalStatus | null
  address: string
  occupation: string
  notes: string
  photoUrl: string
  baptismStatus: MemberBaptismStatus | null
  baptismDate: string | null
}

export type MemberDetailResponse = MemberResponse & {
  groups: { id: string; name: string }[]
}

export const relationshipCreateSchema = z.object({
  relatedMemberId: z.string().uuid(),
  relationType: memberRelationTypeSchema,
})
export type RelationshipCreateInput = z.infer<typeof relationshipCreateSchema>

export type MemberRelationshipResponse = {
  relatedMemberId: string
  relatedMemberName: string
  relationType: MemberRelationType
  // human-readable, resolved relative to the member whose relationships were requested
  label: string
}

// ---------------------------------------------------------------------------
// Households
// ---------------------------------------------------------------------------

export const householdCreateSchema = z.object({
  name: z.string().min(1).max(100),
  address: z.string().max(500).or(z.literal("")),
  primaryContactMemberId: z.string().uuid().optional(),
  memberIds: z.array(z.string().uuid()).optional(),
})
export type HouseholdCreateInput = z.infer<typeof householdCreateSchema>

export const householdUpdateSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  address: z.string().max(500).or(z.literal("")).optional(),
  primaryContactMemberId: z.string().uuid().nullable().optional(),
})
export type HouseholdUpdateInput = z.infer<typeof householdUpdateSchema>

export type HouseholdResponse = {
  id: string
  name: string
  address: string
  primaryContact: { id: string; name: string } | null
  members: { id: string; name: string }[]
  memberCount: number
}

export type HouseholdCountResponse = {
  totalFamilies: number
}

// ---------------------------------------------------------------------------
// Groups
// ---------------------------------------------------------------------------

export const groupCreateSchema = z.object({
  name: z.string().min(1).max(100),
  leaderId: z.string().uuid(),
  scopeTag: tagNameSchema,
  memberIds: z.array(z.string().uuid()),
  schedule: z.string().max(100).or(z.literal("")),
  location: z.string().max(200).or(z.literal("")),
})
export type GroupCreateInput = z.infer<typeof groupCreateSchema>

export const groupUpdateSchema = groupCreateSchema.partial()
export type GroupUpdateInput = z.infer<typeof groupUpdateSchema>

export type GroupSummaryResponse = {
  id: string
  name: string
  leader: { id: string; name: string } | null
  scopeTag: string
  members: { id: string; name: string }[]
  memberCount: number
  schedule: string
  location: string
  lastSessionDate: string | null
  lastSessionPresent: number | null
}

export type SessionExcused = { memberId: string; reason: string }

export type SessionResponse = {
  id: string
  groupId: string
  date: string
  // Only members marked present. Excused members are listed in `excused`;
  // anyone on the roster in neither list was absent.
  presentIds: string[]
  excused: SessionExcused[]
  topic: string
  prayerNotes: string
}

export type GroupDetailResponse = {
  id: string
  name: string
  leader: { id: string; name: string } | null
  scopeTag: string
  schedule: string
  location: string
  members: MemberResponse[]
  sessions: SessionResponse[]
  stats: {
    meetingsLogged: number
    avgAttendance: number
    memberCount: number
  }
}

// ---------------------------------------------------------------------------
// Rooms
// ---------------------------------------------------------------------------

export const roomCreateSchema = z.object({
  name: z.string().min(1).max(100),
  capacity: z.number().int().positive().nullable().optional(),
  description: z.string().max(500).or(z.literal("")),
  isActive: z.boolean().default(true),
})
export type RoomCreateInput = z.infer<typeof roomCreateSchema>

export const roomUpdateSchema = roomCreateSchema.partial()
export type RoomUpdateInput = z.infer<typeof roomUpdateSchema>

export type RoomResponse = {
  id: string
  name: string
  capacity: number | null
  description: string
  isActive: boolean
}

// ---------------------------------------------------------------------------
// Assets
// ---------------------------------------------------------------------------

export const assetCategorySchema = z.enum(["vehicle", "equipment", "other"])
export type AssetCategory = z.infer<typeof assetCategorySchema>

export const assetCreateSchema = z.object({
  name: z.string().min(1).max(100),
  category: assetCategorySchema.default("other"),
  description: z.string().max(500).or(z.literal("")),
  isActive: z.boolean().default(true),
})
export type AssetCreateInput = z.infer<typeof assetCreateSchema>

export const assetUpdateSchema = assetCreateSchema.partial()
export type AssetUpdateInput = z.infer<typeof assetUpdateSchema>

export type AssetResponse = {
  id: string
  name: string
  category: AssetCategory
  description: string
  isActive: boolean
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

export const bookingResourceTypeSchema = z.enum(["room", "asset"])
export type BookingResourceType = z.infer<typeof bookingResourceTypeSchema>

export const bookingResourceRefSchema = z.object({
  type: bookingResourceTypeSchema,
  id: z.string().uuid(),
})
export type BookingResourceRef = z.infer<typeof bookingResourceRefSchema>

export type EventResourceResponse = { type: BookingResourceType; id: string; name: string }

export const eventCreateSchema = z
  .object({
    title: z.string().min(1).max(100),
    description: z.string().max(2000).or(z.literal("")),
    resources: z.array(bookingResourceRefSchema).max(20).default([]),
    startAt: z.coerce.date(),
    endAt: z.coerce.date(),
    isPublic: z.boolean().default(false),
  })
  .refine((v) => v.endAt > v.startAt, { message: "end must be after start", path: ["endAt"] })
export type EventCreateInput = z.infer<typeof eventCreateSchema>

export const eventUpdateSchema = z.object({
  title: z.string().min(1).max(100).optional(),
  description: z.string().max(2000).or(z.literal("")).optional(),
  // When present, replaces the event's whole resource list.
  resources: z.array(bookingResourceRefSchema).max(20).optional(),
  startAt: z.coerce.date().optional(),
  endAt: z.coerce.date().optional(),
  isPublic: z.boolean().optional(),
})
export type EventUpdateInput = z.infer<typeof eventUpdateSchema>

export type EventResponse = {
  id: string
  title: string
  description: string
  startAt: string
  endAt: string
  isPublic: boolean
  resources: EventResourceResponse[]
}

// ---------------------------------------------------------------------------
// Bookings
// ---------------------------------------------------------------------------

// pending = a request waiting for approval. Only confirmed bookings hold the slot.
export const bookingStatusSchema = z.enum(["pending", "confirmed", "rejected", "cancelled"])
export type BookingStatus = z.infer<typeof bookingStatusSchema>

export const bookingCreateSchema = z
  .object({
    resource: bookingResourceRefSchema,
    title: z.string().min(1).max(100),
    startAt: z.coerce.date(),
    endAt: z.coerce.date(),
    memberId: z.string().uuid().nullable().optional(),
    borrowerName: z.string().trim().min(1).max(100),
    borrowerContact: z.string().max(100).default(""),
    notes: z.string().max(2000).default(""),
  })
  .refine((v) => v.endAt > v.startAt, { message: "end must be after start", path: ["endAt"] })
export type BookingCreateInput = z.infer<typeof bookingCreateSchema>

export const bookingUpdateSchema = z.object({
  title: z.string().min(1).max(100).optional(),
  startAt: z.coerce.date().optional(),
  endAt: z.coerce.date().optional(),
  status: bookingStatusSchema.optional(),
  memberId: z.string().uuid().nullable().optional(),
  borrowerName: z.string().max(100).optional(),
  borrowerContact: z.string().max(100).optional(),
  notes: z.string().max(2000).optional(),
  // Reason shown to the requester; stored only together with an approval or rejection.
  decisionNote: z.string().trim().max(500).optional(),
})
export type BookingUpdateInput = z.infer<typeof bookingUpdateSchema>

export const bookingListQuerySchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  roomId: z.string().uuid().optional(),
  assetId: z.string().uuid().optional(),
  status: bookingStatusSchema.optional(),
})
export type BookingListQuery = z.infer<typeof bookingListQuerySchema>

export type BookingResponse = {
  id: string
  resource: EventResourceResponse
  eventId: string | null
  title: string
  startAt: string
  endAt: string
  status: BookingStatus
  memberId: string | null
  borrowerName: string
  borrowerContact: string
  notes: string
  // Who entered the booking, and so may change it. Null for event bookings.
  createdBy: { id: string; name: string } | null
  decisionNote: string
}

// ---------------------------------------------------------------------------
// Scheduling
// ---------------------------------------------------------------------------

export const instanceTypeCreateSchema = z.object({
  name: z.string().min(1).max(50),
  sortOrder: z.number().int().default(0),
})
export type InstanceTypeCreateInput = z.infer<typeof instanceTypeCreateSchema>

export const instanceTypeUpdateSchema = z.object({
  name: z.string().min(1).max(50).optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
})
export type InstanceTypeUpdateInput = z.infer<typeof instanceTypeUpdateSchema>

export type InstanceTypeResponse = {
  id: string
  name: string
  sortOrder: number
  isActive: boolean
}

export const roleTemplateCreateSchema = z.object({
  name: z.string().min(1).max(50),
  sortOrder: z.number().int().default(0),
})
export type RoleTemplateCreateInput = z.infer<typeof roleTemplateCreateSchema>

export const roleTemplateUpdateSchema = z.object({
  name: z.string().min(1).max(50).optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
})
export type RoleTemplateUpdateInput = z.infer<typeof roleTemplateUpdateSchema>

export type RoleTemplateResponse = {
  id: string
  name: string
  sortOrder: number
  isActive: boolean
}

export const scheduleEventCreateSchema = z.object({
  date: isoDate,
  scriptureRef: z.string().max(300).or(z.literal("")),
  theme: z.string().max(500).or(z.literal("")),
})
export type ScheduleEventCreateInput = z.infer<typeof scheduleEventCreateSchema>

export const scheduleEventUpdateSchema = scheduleEventCreateSchema.partial()
export type ScheduleEventUpdateInput = z.infer<typeof scheduleEventUpdateSchema>

export type ScheduleEventResponse = {
  id: string
  date: string
  scriptureRef: string
  theme: string
}

export const serviceInstanceCreateSchema = z.object({
  instanceTypeId: z.string().uuid(),
  sortOrder: z.number().int().default(0),
})
export type ServiceInstanceCreateInput = z.infer<typeof serviceInstanceCreateSchema>

export type ServiceInstanceResponse = {
  id: string
  eventId: string
  instanceType: { id: string; name: string }
  sortOrder: number
}

export const roleAssignmentCreateSchema = z
  .object({
    roleTemplateId: z.string().uuid(),
    memberId: z.string().uuid().nullable().optional(),
    freeText: z.string().max(200).optional(),
    sortOrder: z.number().int().default(0),
  })
  .refine((v) => Boolean(v.memberId) !== Boolean(v.freeText && v.freeText.trim().length > 0), {
    message: "provide exactly one of memberId or freeText",
    path: ["freeText"],
  })
export type RoleAssignmentCreateInput = z.infer<typeof roleAssignmentCreateSchema>

// A member's answer to their roster assignment, given on the public
// signed-link page. Free-text assignments stay "pending" (no one to ask).
export const rosterResponseStatuses = ["pending", "confirmed", "declined"] as const
export type RosterResponseStatus = (typeof rosterResponseStatuses)[number]

export type RoleAssignmentConfirmation = {
  status: RosterResponseStatus
  respondedAt: string | null
  declineReason: string
  notifiedAt: string | null
}

export type RoleAssignmentResponse = {
  id: string
  roleTemplateId: string
  member: { id: string; name: string } | null
  freeText: string
  sortOrder: number
  confirmation: RoleAssignmentConfirmation
}

export const rosterNotifySchema = z.object({
  // Language of the email; the web app sends the leader's UI language.
  locale: z.enum(["en", "id"]).default("id"),
})
export type RosterNotifyInput = z.infer<typeof rosterNotifySchema>

export type RosterLinkResponse = { url: string }

export type RosterNotifyResponse = {
  // null when the member has no email address: share `url` by hand instead.
  sentTo: "email" | null
  url: string
  notifiedAt: string | null
}

export const rosterRespondSchema = z.object({
  status: z.enum(["confirmed", "declined"]),
  reason: z.string().trim().max(500).optional(),
})
export type RosterRespondInput = z.infer<typeof rosterRespondSchema>

// What the public confirm page shows. Only this assignment; no contact details.
export type RosterAssignmentPublicResponse = {
  churchName: string
  date: string
  theme: string
  serviceName: string
  roleName: string
  memberName: string
  status: RosterResponseStatus
  respondedAt: string | null
  declineReason: string
  // false once the service day has begun (Asia/Jakarta); answers are then rejected
  open: boolean
}

export type ScheduleEventDetailResponse = ScheduleEventResponse & {
  instances: (ServiceInstanceResponse & { assignments: RoleAssignmentResponse[] })[]
}

// ---------------------------------------------------------------------------
// Attendance
// ---------------------------------------------------------------------------

export const SESSION_EXCUSE_REASON_MAX = 200

export const sessionExcusedSchema = z.object({
  memberId: z.string().uuid(),
  reason: z.string().trim().max(SESSION_EXCUSE_REASON_MAX).default(""),
})

// Attendance is three-state: present (in presentIds), excused (in excused,
// with an optional reason) or absent (in neither). A member may appear once.
export const sessionCreateSchema = z.object({
  date: isoDate,
  topic: z.string().max(200).or(z.literal("")),
  presentIds: z.array(z.string().uuid()),
  excused: z.array(sessionExcusedSchema).default([]),
  prayerNotes: z.string().max(2000).or(z.literal("")),
})
export type SessionCreateInput = z.infer<typeof sessionCreateSchema>

// Partial, like groupUpdateSchema. When presentIds and/or excused is given the
// session's whole attendance set is replaced; an omitted list keeps its
// current value.
export const sessionUpdateSchema = sessionCreateSchema.partial()
export type SessionUpdateInput = z.infer<typeof sessionUpdateSchema>

export type AttendanceHeatmapResponse = {
  weeks: { start: string; end: string }[]
  groups: {
    groupId: string
    groupName: string
    memberCount: number
    cells: { rate: number | null; present: number; sessions: number }[]
  }[]
}

// ---------------------------------------------------------------------------
// Care & prayer requests
// ---------------------------------------------------------------------------

export const careRequestTypeSchema = z.enum(["prayer", "care"])
export type CareRequestType = z.infer<typeof careRequestTypeSchema>

export const careRequestStatusSchema = z.enum(["open", "closed"])
export type CareRequestStatus = z.infer<typeof careRequestStatusSchema>

export const careRequestSourceSchema = z.enum(["leader", "member"])
export type CareRequestSource = z.infer<typeof careRequestSourceSchema>

// Calendar date (no time zone): "due Friday" means the same day for everyone.
export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD")

export const careRequestCreateSchema = z.object({
  memberId: z.string().uuid(),
  type: careRequestTypeSchema,
  body: z.string().trim().min(1, "body is required").max(2000),
  // Defaults (service): assignee = caller, due = today + 7 days.
  assignedToUserId: z.string().uuid().optional(),
  dueAt: isoDateSchema.optional(),
})
export type CareRequestCreateInput = z.infer<typeof careRequestCreateSchema>

export const careRequestUpdateSchema = z.object({
  type: careRequestTypeSchema.optional(),
  body: z.string().trim().min(1, "body is required").max(2000).optional(),
  assignedToUserId: z.string().uuid().nullable().optional(),
  dueAt: isoDateSchema.nullable().optional(),
})
export type CareRequestUpdateInput = z.infer<typeof careRequestUpdateSchema>

export const careRequestCloseSchema = z.object({
  note: z.string().trim().max(2000).optional(),
})
export type CareRequestCloseInput = z.infer<typeof careRequestCloseSchema>

export type CareRequestResponse = {
  id: string
  memberId: string
  memberName: string
  type: CareRequestType
  body: string
  status: CareRequestStatus
  source: CareRequestSource
  submittedBy: { id: string; name: string } | null
  assignedTo: { id: string; name: string } | null
  dueAt: string | null
  // Derived: open and past its due date (Asia/Jakarta calendar day).
  overdue: boolean
  closedAt: string | null
  closedBy: { id: string; name: string } | null
  closeNote: string | null
  createdAt: string
  updatedAt: string
}

export type CareRequestAssigneeResponse = { id: string; name: string }

// ---------------------------------------------------------------------------
// Pastoral notes (private: visible only to the author and org admins)
// ---------------------------------------------------------------------------

export const pastoralNoteSourceSchema = z.enum(["web", "telegram"])
export type PastoralNoteSource = z.infer<typeof pastoralNoteSourceSchema>

export const pastoralNoteBodySchema = z.object({
  body: z.string().trim().min(1, "body is required").max(5000),
})
export type PastoralNoteBodyInput = z.infer<typeof pastoralNoteBodySchema>

export type PastoralNoteResponse = {
  id: string
  memberId: string
  body: string
  source: PastoralNoteSource
  // null when the author's account was deleted
  author: { id: string; name: string } | null
  createdAt: string
  updatedAt: string
  // Computed for the caller: edit = author only; delete = author or org admin.
  canEdit: boolean
  canDelete: boolean
}

// ---------------------------------------------------------------------------
// Spiritual journey (milestones, discipleship courses, leadership potential)
// ---------------------------------------------------------------------------

export const milestoneTypeSchema = z.enum([
  "first_visit",
  "follow_up_contact",
  "joined_class",
  "joined_group",
  "baptism",
  "sidi",
  "catechism_completed",
])
export type MilestoneType = z.infer<typeof milestoneTypeSchema>

export const courseKindSchema = z.enum([
  "catechism",
  "baptism_prep",
  "sidi_prep",
  "discipleship",
  "other",
])
export type CourseKind = z.infer<typeof courseKindSchema>

export const enrollmentStatusSchema = z.enum(["enrolled", "completed", "dropped"])
export type EnrollmentStatus = z.infer<typeof enrollmentStatusSchema>

export const leadershipLevelSchema = z.enum(["emerging", "ready"])
export type LeadershipLevel = z.infer<typeof leadershipLevelSchema>

export const leadershipTargetRoleSchema = z.enum(["cell_leader", "ministry_coordinator"])
export type LeadershipTargetRole = z.infer<typeof leadershipTargetRoleSchema>

export const pipelineStageSchema = z.enum([
  "newcomer_followup",
  "baptism_ready",
  "sidi_ready",
  "leader_candidate",
])
export type PipelineStage = z.infer<typeof pipelineStageSchema>

// Configurable journey stages.  A stage can surface members automatically from
// a rule, and can always also contain explicit manual assignments.
export const journeyStageRuleSchema = z.enum([
  "manual",
  "newcomer_followup",
  "course_completed",
  "leadership_ready",
])
export type JourneyStageRule = z.infer<typeof journeyStageRuleSchema>

const journeyStageFields = z.object({
    name: z.string().trim().min(1, "name is required").max(100),
    description: z.string().trim().max(500).optional(),
    rule: journeyStageRuleSchema.default("manual"),
    reminderDays: z.number().int().min(0).max(365).default(0),
    courseKind: courseKindSchema.optional(),
    sortOrder: z.number().int().min(0).max(999).default(0),
    active: z.boolean().default(true),
  })

export const journeyStageCreateSchema = journeyStageFields
  .superRefine((value, ctx) => {
    if (value.rule === "course_completed" && !value.courseKind) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["courseKind"], message: "course kind is required" })
    }
  })
export type JourneyStageCreateInput = z.infer<typeof journeyStageCreateSchema>

export const journeyStageUpdateSchema = journeyStageFields.partial()
export type JourneyStageUpdateInput = z.infer<typeof journeyStageUpdateSchema>

export const journeyStageAssignmentCreateSchema = z.object({ memberId: z.string().uuid() })
export type JourneyStageAssignmentCreateInput = z.infer<typeof journeyStageAssignmentCreateSchema>

export const courseCreateSchema = z.object({
  name: z.string().trim().min(1, "name is required").max(100),
  kind: courseKindSchema,
})
export type CourseCreateInput = z.infer<typeof courseCreateSchema>

export const courseUpdateSchema = z.object({
  name: z.string().trim().min(1, "name is required").max(100).optional(),
  kind: courseKindSchema.optional(),
})
export type CourseUpdateInput = z.infer<typeof courseUpdateSchema>

export const milestoneCreateSchema = z.object({
  type: milestoneTypeSchema,
  achievedAt: isoDate,
  note: z.string().trim().max(2000).optional(),
})
export type MilestoneCreateInput = z.infer<typeof milestoneCreateSchema>

export const enrollmentCreateSchema = z.object({
  courseId: z.string().uuid(),
  startedAt: isoDate.optional(),
})
export type EnrollmentCreateInput = z.infer<typeof enrollmentCreateSchema>

export const enrollmentUpdateSchema = z.object({
  status: enrollmentStatusSchema,
})
export type EnrollmentUpdateInput = z.infer<typeof enrollmentUpdateSchema>

export const leadershipAssessmentCreateSchema = z.object({
  level: leadershipLevelSchema,
  targetRole: leadershipTargetRoleSchema,
  note: z.string().trim().max(2000).optional(),
})
export type LeadershipAssessmentCreateInput = z.infer<typeof leadershipAssessmentCreateSchema>

export const pipelineQuerySchema = z.object({
  stage: z.string().uuid(),
  // Kept during the transition for older API consumers; the configured stage
  // owns its actual reminder delay.
  followUpDays: z.coerce.number().int().min(1).max(365).optional(),
})
export type PipelineQuery = z.infer<typeof pipelineQuerySchema>

export type CourseResponse = {
  id: string
  name: string
  kind: CourseKind
  enrollmentCount: number
}

export type MilestoneResponse = {
  id: string
  memberId: string
  type: MilestoneType
  achievedAt: string
  note: string | null
  recordedBy: { id: string; name: string } | null
  createdAt: string
}

export type EnrollmentResponse = {
  id: string
  memberId: string
  course: { id: string; name: string; kind: CourseKind }
  status: EnrollmentStatus
  startedAt: string
  completedAt: string | null
}

export type LeadershipAssessmentResponse = {
  id: string
  memberId: string
  level: LeadershipLevel
  targetRole: LeadershipTargetRole
  note: string | null
  assessedBy: { id: string; name: string } | null
  assessedAt: string
}

// A manual journey-stage assignment of one member.
export type MemberStageAssignmentResponse = {
  stageId: string
  name: string
  assignedAt: string
}

export type MemberJourneyResponse = {
  // manual stage assignments, oldest first
  stages: MemberStageAssignmentResponse[]
  milestones: MilestoneResponse[]
  enrollments: EnrollmentResponse[]
  // newest first; [0] is the current assessment
  assessments: LeadershipAssessmentResponse[]
}

export type PipelineRowResponse = {
  memberId: string
  memberName: string
  tags: string[]
  stage: string
  daysSince: number | null
  courseName: string | null
  leadership: { level: LeadershipLevel; targetRole: LeadershipTargetRole } | null
}

export type JourneyStageResponse = {
  id: string
  name: string
  description: string | null
  rule: JourneyStageRule
  reminderDays: number
  courseKind: CourseKind | null
  sortOrder: number
  active: boolean
}

// ---------------------------------------------------------------------------
// Invites
// ---------------------------------------------------------------------------

export const inviteCreateSchema = z.object({
  email: z.string().email().max(255),
  roleIds: z.array(z.string().uuid()).min(1, "pick at least one role"),
  scopeTags: z.array(tagNameSchema).min(1, "pick at least one scope tag"),
  // Language of the invite email; the web app sends the inviter's UI language.
  locale: z.enum(["en", "id"]).default("id"),
})
export type InviteCreateInput = z.infer<typeof inviteCreateSchema>

export type InviteResponse = {
  id: string
  email: string
  roles: { id: string; name: string }[]
  scopeTags: string[]
  status: "pending" | "accepted" | "revoked" | "expired"
  createdAt: string
  expiresAt: string
}

export type InvitePreviewResponse = {
  orgName: string
  email: string
  roles: { id: string; name: string }[]
  scopeTags: string[]
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export type HealthResponse = { status: "ok" }

export type DashboardResponse = {
  memberCount: number
  activeCount: number
  newcomerCount: number
  groupCount: number
  avgAttendance: number
  recentSessions: {
    id: string
    groupId: string
    groupName: string
    date: string
    topic: string
    presentCount: number
    presentNames: string[]
  }[]
  tagHistogram: { tag: string; count: number }[]
  prayerNotes: { groupName: string; date: string; notes: string }[]
  upcomingBirthdays: {
    memberId: string
    name: string
    photoUrl: string
    dateOfBirth: string
    daysUntil: number
  }[]
  membersWithoutGroup: {
    memberId: string
    name: string
    photoUrl: string
  }[]
  attendanceAlerts: {
    memberId: string
    name: string
    photoUrl: string
    groupId: string
    groupName: string
    missedMeetings: number
  }[]
}

// ---------------------------------------------------------------------------
// Telegram
// ---------------------------------------------------------------------------

export type TelegramLinkStatusResponse =
  | { linked: true; telegramUsername: string | null }
  | {
      linked: false
      // True when the previous link ended because the user blocked the bot
      disconnected: boolean
      code: string
      expiresAt: string
      botConfigured: boolean
      botUsername: string | null
    }

export const organizationInviteCreateSchema = z.object({
  email: z.string().email().max(255),
})
export type OrganizationInviteCreateInput = z.infer<typeof organizationInviteCreateSchema>
export type OrganizationInviteResponse = { id: string; email: string; url: string; expiresAt: string }

// ---------------------------------------------------------------------------
// Weekly leader digest
// ---------------------------------------------------------------------------

export const digestLocaleSchema = z.enum(["en", "id"])
export type DigestLocale = z.infer<typeof digestLocaleSchema>

export const digestPreferencesSchema = z.object({
  enabled: z.boolean(),
  locale: digestLocaleSchema,
})
export type DigestPreferencesInput = z.infer<typeof digestPreferencesSchema>
export type DigestPreferencesResponse = DigestPreferencesInput

export type DigestPreviewResponse = {
  kind: "personal" | "admin"
  // true = nothing to report this week, so no message would be sent
  empty: boolean
  subject: string
  text: string
}

// ---------------------------------------------------------------------------
// Google (sign-in and org-level Calendar sync)
// ---------------------------------------------------------------------------

export type AuthConfigResponse = { googleSignIn: boolean }

// Each toggle owns one app-created Google calendar; turning it off deletes that calendar.
export const googleCalendarSettingsSchema = z.object({
  syncEvents: z.boolean().optional(),
  syncRooms: z.boolean().optional(),
  syncAssets: z.boolean().optional(),
})
export type GoogleCalendarSettingsInput = z.infer<typeof googleCalendarSettingsSchema>

export type GoogleCalendarStatusResponse = {
  // false = the server has no Google OAuth client configured
  configured: boolean
  connected: boolean
  googleEmail: string | null
  syncEvents: boolean
  syncRooms: boolean
  syncAssets: boolean
  // Last sync failure, cleared by the next successful sync
  lastError: string | null
  // The stored Google grant no longer works; only reconnecting fixes it
  needsReconnect: boolean
  lastSyncedAt: string | null
}

export type GoogleConnectUrlResponse = { url: string }

// ── Platform AI (providers, models, fallback order, usage) ─────────────────

const aiPrice = z.number().min(0).nullable()

export const aiProviderCreateSchema = z.object({
  name: z.string().trim().min(1).max(60),
  baseUrl: z.string().url(),
  apiKey: z.string().min(1),
})
export type AiProviderCreateInput = z.infer<typeof aiProviderCreateSchema>

// Omit apiKey to keep the stored key; changing baseUrl requires a new apiKey.
export const aiProviderUpdateSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  baseUrl: z.string().url().optional(),
  enabled: z.boolean().optional(),
  apiKey: z.string().min(1).optional(),
})
export type AiProviderUpdateInput = z.infer<typeof aiProviderUpdateSchema>

export const aiModelCreateSchema = z.object({
  providerId: z.string().uuid(),
  modelId: z.string().trim().min(1).max(200),
  label: z.string().trim().max(100).nullable().optional(),
  inputPricePerMtok: aiPrice.optional(),
  outputPricePerMtok: aiPrice.optional(),
})
export type AiModelCreateInput = z.infer<typeof aiModelCreateSchema>

export const aiModelUpdateSchema = z.object({
  label: z.string().trim().max(100).nullable().optional(),
  inputPricePerMtok: aiPrice.optional(),
  outputPricePerMtok: aiPrice.optional(),
  enabled: z.boolean().optional(),
})
export type AiModelUpdateInput = z.infer<typeof aiModelUpdateSchema>

export const aiFallbackOrderSchema = z.object({
  modelIds: z.array(z.string().uuid()).max(20),
})
export type AiFallbackOrderInput = z.infer<typeof aiFallbackOrderSchema>

// `to` is inclusive.
export const aiUsageQuerySchema = z.object({
  from: isoDate,
  to: isoDate,
  groupBy: z.enum(["org", "model"]).default("org"),
})
export type AiUsageQueryInput = z.infer<typeof aiUsageQuerySchema>

export const aiOrgUsageQuerySchema = aiUsageQuerySchema.omit({ groupBy: true })
export type AiOrgUsageQueryInput = z.infer<typeof aiOrgUsageQuerySchema>

export type AiProviderResponse = {
  id: string
  name: string
  baseUrl: string
  // the key itself is never returned
  apiKeyLast4: string
  enabled: boolean
  createdAt: string
}

export type AiProviderTestResponse = {
  ok: boolean
  httpStatus: number | null
  error: string | null
}

export type AiCatalogModel = {
  modelId: string
  inputPricePerMtok: number | null
  outputPricePerMtok: number | null
}

export type AiCatalogResponse = { models: AiCatalogModel[] }

export type AiModelResponse = {
  id: string
  providerId: string
  providerName: string
  modelId: string
  label: string | null
  inputPricePerMtok: number | null
  outputPricePerMtok: number | null
  enabled: boolean
  // 0-based place in the fallback order; null = not in it
  fallbackPosition: number | null
}

export type AiFallbackResponse = {
  profileName: string
  models: AiModelResponse[]
}

export type AiUsageRow = {
  // org id, user id ("deleted" for a since-deleted user, with an empty label), or "provider/model"
  key: string
  label: string
  calls: number
  errors: number
  inputTokens: number
  outputTokens: number
  costUsd: number
  // successful calls with no known cost (not counted in costUsd)
  unpricedCalls: number
  avgLatencyMs: number
}

export type AiUsageResponse = { from: string; to: string; rows: AiUsageRow[] }

export type AiOrgUsageResponse = {
  from: string
  to: string
  orgId: string
  orgName: string
  byUser: AiUsageRow[]
  byModel: AiUsageRow[]
}
