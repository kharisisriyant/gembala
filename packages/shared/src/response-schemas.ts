import { z } from "zod"
import {
  NOTIFICATION_CATEGORIES,
  type NotificationItemResponse,
  type NotificationListResponse,
  type NotificationPreferencesResponse,
  type NotificationReadAllResponse,
  type NotificationUnreadCountResponse,
  type NotificationUnsubscribePreviewResponse,
} from "./notifications.js"
import {
  careRequestSourceSchema,
  pastoralNoteSourceSchema,
  digestPreferencesSchema,
  careRequestStatusSchema,
  careRequestTypeSchema,
  courseKindSchema,
  enrollmentStatusSchema,
  leadershipLevelSchema,
  leadershipTargetRoleSchema,
  milestoneTypeSchema,
  pipelineStageSchema,
  journeyStageRuleSchema,
  memberBaptismStatusSchema,
  memberGenderSchema,
  memberMaritalStatusSchema,
  memberRelationTypeSchema,
  memberStatusSchema,
  type AttendanceHeatmapResponse,
  type AuthResponse,
  type AuthConfigResponse,
  type CsrfResponse,
  type HealthResponse,
  type GoogleCalendarStatusResponse,
  type GoogleConnectUrlResponse,
  type AiProviderResponse,
  type AiProviderTestResponse,
  type AiCatalogResponse,
  type AiModelResponse,
  type AiFallbackResponse,
  type AiUsageRow,
  type AiUsageResponse,
  type AiOrgUsageResponse,
  type OrganizationInviteResponse,
  type CareRequestAssigneeResponse,
  type DigestPreferencesResponse,
  type DigestPreviewResponse,
  type CareRequestResponse,
  type PastoralNoteResponse,
  type CourseResponse,
  type DashboardResponse,
  type EventResponse,
  type GroupDetailResponse,
  type GroupSummaryResponse,
  type HouseholdCountResponse,
  type HouseholdResponse,
  type InstanceTypeResponse,
  type InvitePreviewResponse,
  type InviteResponse,
  type LeadershipAssessmentResponse,
  type JourneyStageResponse,
  type MeResponse,
  type MemberDetailResponse,
  type MemberImportResult,
  type MemberJourneyResponse,
  type MemberStageAssignmentResponse,
  type MemberRelationshipResponse,
  type MemberResponse,
  type MilestoneResponse,
  type PipelineRowResponse,
  type EnrollmentResponse,
  type RoleAssignmentResponse,
  type RosterAssignmentPublicResponse,
  type RosterLinkResponse,
  type RosterNotifyResponse,
  rosterResponseStatuses,
  type RoleResponse,
  type RoleTemplateResponse,
  type RoomResponse,
  type AssetResponse,
  type BookingResponse,
  type ScheduleEventDetailResponse,
  type ScheduleEventResponse,
  type ServiceInstanceResponse,
  type SessionResponse,
  type TagResponse,
  type TeamMemberResponse,
  type TelegramLinkStatusResponse,
} from "./schemas.js"

// Zod mirrors of the response types in schemas.ts. They exist so the API can
// generate OpenAPI response schemas; each `satisfies` clause keeps the schema
// assignable to its TypeScript type, so a drift fails the build.

const idName = z.object({ id: z.string().uuid(), name: z.string() })

export const meResponseSchema = z.object({
  isPlatformAdmin: z.boolean(),
  user: z.object({ id: z.string().uuid(), name: z.string(), email: z.string() }),
  org: idName,
  roles: z.array(idName),
  isSystemAdmin: z.boolean(),
  permissions: z
    .array(z.string())
    .describe('Resolved "resource:action" keys; empty when isSystemAdmin is true'),
  scopeTags: z.array(z.string()).nullable().describe("null = full access (system admin)"),
}) satisfies z.ZodType<MeResponse>

export const authResponseSchema = z.object({
  accessToken: z.string().describe("Short-lived JWT bearer token"),
  me: meResponseSchema,
}) satisfies z.ZodType<AuthResponse>

export const csrfResponseSchema = z.object({
  csrfToken: z.string().describe("Synchronizer token required to refresh a cookie session"),
}) satisfies z.ZodType<CsrfResponse>

export const roleResponseSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string(),
  isSystemAdmin: z.boolean(),
  permissions: z.array(z.string()),
  memberCount: z.number().int(),
}) satisfies z.ZodType<RoleResponse>

export const teamMemberResponseSchema = z.object({
  membershipId: z.string().uuid(),
  user: z.object({ id: z.string().uuid(), name: z.string(), email: z.string() }),
  roles: z.array(idName),
  scopeTags: z.array(z.string()).nullable(),
}) satisfies z.ZodType<TeamMemberResponse>

export const tagResponseSchema = z.object({
  name: z.string(),
  parent: z.string().nullable(),
  description: z.string().optional(),
  directCount: z.number().int().describe("Members tagged directly with this tag"),
  subtreeCount: z.number().int().describe("Members tagged with this tag or any descendant"),
}) satisfies z.ZodType<TagResponse>

export const memberResponseSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  email: z.string(),
  phone: z.string(),
  tags: z.array(z.string()),
  status: memberStatusSchema,
  joinedAt: z.string().describe("ISO date (YYYY-MM-DD)"),
  dateOfBirth: z.string().nullable(),
  gender: memberGenderSchema.nullable(),
  maritalStatus: memberMaritalStatusSchema.nullable(),
  address: z.string(),
  occupation: z.string(),
  notes: z.string(),
  photoUrl: z.string(),
  baptismStatus: memberBaptismStatusSchema.nullable(),
  baptismDate: z.string().nullable(),
}) satisfies z.ZodType<MemberResponse>

export const memberDetailResponseSchema = memberResponseSchema.extend({
  groups: z.array(idName),
}) satisfies z.ZodType<MemberDetailResponse>

export const memberImportResultSchema = z.object({
  created: z.array(memberResponseSchema),
  errors: z.array(z.object({ row: z.number().int(), name: z.string(), message: z.string() })),
}) satisfies z.ZodType<MemberImportResult>

export const memberRelationshipResponseSchema = z.object({
  relatedMemberId: z.string().uuid(),
  relatedMemberName: z.string(),
  relationType: memberRelationTypeSchema,
  label: z
    .string()
    .describe("Human-readable, resolved relative to the member whose relationships were requested"),
}) satisfies z.ZodType<MemberRelationshipResponse>

export const householdResponseSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  address: z.string(),
  primaryContact: idName.nullable(),
  members: z.array(idName),
  memberCount: z.number().int(),
}) satisfies z.ZodType<HouseholdResponse>

export const householdCountResponseSchema = z.object({
  totalFamilies: z.number().int(),
}) satisfies z.ZodType<HouseholdCountResponse>

export const groupSummaryResponseSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  leader: idName.nullable(),
  scopeTag: z.string(),
  members: z.array(idName),
  memberCount: z.number().int(),
  schedule: z.string(),
  location: z.string(),
  lastSessionDate: z.string().nullable(),
  lastSessionPresent: z.number().int().nullable(),
}) satisfies z.ZodType<GroupSummaryResponse>

export const sessionResponseSchema = z.object({
  id: z.string().uuid(),
  groupId: z.string().uuid(),
  date: z.string(),
  presentIds: z.array(z.string().uuid()).describe("Members marked present"),
  excused: z
    .array(z.object({ memberId: z.string().uuid(), reason: z.string() }))
    .describe("Members excused from this session, with an optional reason"),
  topic: z.string(),
  prayerNotes: z.string(),
}) satisfies z.ZodType<SessionResponse>

export const groupDetailResponseSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  leader: idName.nullable(),
  scopeTag: z.string(),
  schedule: z.string(),
  location: z.string(),
  members: z.array(memberResponseSchema),
  sessions: z.array(sessionResponseSchema),
  stats: z.object({
    meetingsLogged: z.number().int(),
    avgAttendance: z.number(),
    memberCount: z.number().int(),
  }),
}) satisfies z.ZodType<GroupDetailResponse>

export const attendanceHeatmapResponseSchema = z.object({
  weeks: z.array(z.object({ start: z.string(), end: z.string() })),
  groups: z.array(
    z.object({
      groupId: z.string().uuid(),
      groupName: z.string(),
      memberCount: z.number().int(),
      cells: z.array(
        z.object({
          rate: z.number().nullable(),
          present: z.number().int(),
          sessions: z.number().int(),
        }),
      ),
    }),
  ),
}) satisfies z.ZodType<AttendanceHeatmapResponse>

export const roomResponseSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  capacity: z.number().int().nullable(),
  description: z.string(),
  isActive: z.boolean(),
}) satisfies z.ZodType<RoomResponse>

export const assetResponseSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  category: z.enum(["vehicle", "equipment", "other"]),
  description: z.string(),
  isActive: z.boolean(),
}) satisfies z.ZodType<AssetResponse>

const eventResourceSchema = z.object({
  type: z.enum(["room", "asset"]),
  id: z.string().uuid(),
  name: z.string(),
})

export const eventResponseSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  description: z.string(),
  startAt: z.string().describe("ISO 8601 timestamp"),
  endAt: z.string().describe("ISO 8601 timestamp"),
  isPublic: z.boolean(),
  resources: z.array(eventResourceSchema),
}) satisfies z.ZodType<EventResponse>

export const bookingResponseSchema = z.object({
  id: z.string().uuid(),
  resource: eventResourceSchema,
  eventId: z.string().uuid().nullable(),
  title: z.string(),
  startAt: z.string().describe("ISO 8601 timestamp"),
  endAt: z.string().describe("ISO 8601 timestamp"),
  status: z.enum(["pending", "confirmed", "rejected", "cancelled"]),
  memberId: z.string().uuid().nullable(),
  borrowerName: z.string(),
  borrowerContact: z.string(),
  notes: z.string(),
  createdBy: idName.nullable().describe("Who entered the booking; null when it belongs to an event"),
  decisionNote: z.string().describe("Reason given when the request was approved or rejected"),
}) satisfies z.ZodType<BookingResponse>

export const instanceTypeResponseSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
}) satisfies z.ZodType<InstanceTypeResponse>

export const roleTemplateResponseSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
}) satisfies z.ZodType<RoleTemplateResponse>

export const scheduleEventResponseSchema = z.object({
  id: z.string().uuid(),
  date: z.string(),
  scriptureRef: z.string(),
  theme: z.string(),
}) satisfies z.ZodType<ScheduleEventResponse>

export const serviceInstanceResponseSchema = z.object({
  id: z.string().uuid(),
  eventId: z.string().uuid(),
  instanceType: idName,
  sortOrder: z.number().int(),
}) satisfies z.ZodType<ServiceInstanceResponse>

export const roleAssignmentResponseSchema = z.object({
  id: z.string().uuid(),
  roleTemplateId: z.string().uuid(),
  member: idName.nullable(),
  freeText: z.string(),
  sortOrder: z.number().int(),
  confirmation: z.object({
    status: z.enum(rosterResponseStatuses),
    respondedAt: z.string().nullable().describe("ISO 8601 timestamp"),
    declineReason: z.string(),
    notifiedAt: z.string().nullable().describe("ISO 8601 timestamp of the last notify"),
  }),
}) satisfies z.ZodType<RoleAssignmentResponse>

export const rosterLinkResponseSchema = z.object({
  url: z.string().describe("Public confirm/decline link for this assignment"),
}) satisfies z.ZodType<RosterLinkResponse>

export const rosterNotifyResponseSchema = z.object({
  sentTo: z.enum(["email"]).nullable().describe("null when the member has no email; share url by hand"),
  url: z.string(),
  notifiedAt: z.string().nullable(),
}) satisfies z.ZodType<RosterNotifyResponse>

export const rosterAssignmentPublicResponseSchema = z.object({
  churchName: z.string(),
  date: z.string().describe("YYYY-MM-DD"),
  theme: z.string(),
  serviceName: z.string(),
  roleName: z.string(),
  memberName: z.string(),
  status: z.enum(rosterResponseStatuses),
  respondedAt: z.string().nullable(),
  declineReason: z.string(),
  open: z.boolean().describe("false once the service day has begun (Asia/Jakarta)"),
}) satisfies z.ZodType<RosterAssignmentPublicResponse>

export const scheduleEventDetailResponseSchema = scheduleEventResponseSchema.extend({
  instances: z.array(
    serviceInstanceResponseSchema.extend({ assignments: z.array(roleAssignmentResponseSchema) }),
  ),
}) satisfies z.ZodType<ScheduleEventDetailResponse>

export const inviteResponseSchema = z.object({
  id: z.string().uuid(),
  email: z.string(),
  roles: z.array(idName),
  scopeTags: z.array(z.string()),
  status: z.enum(["pending", "accepted", "revoked", "expired"]),
  createdAt: z.string(),
  expiresAt: z.string(),
}) satisfies z.ZodType<InviteResponse>

export const invitePreviewResponseSchema = z.object({
  orgName: z.string(),
  email: z.string(),
  roles: z.array(idName),
  scopeTags: z.array(z.string()),
}) satisfies z.ZodType<InvitePreviewResponse>

export const dashboardResponseSchema = z.object({
  memberCount: z.number().int(),
  activeCount: z.number().int(),
  newcomerCount: z.number().int(),
  groupCount: z.number().int(),
  avgAttendance: z.number(),
  recentSessions: z.array(
    z.object({
      id: z.string().uuid(),
      groupId: z.string().uuid(),
      groupName: z.string(),
      date: z.string(),
      topic: z.string(),
      presentCount: z.number().int(),
      presentNames: z.array(z.string()),
    }),
  ),
  tagHistogram: z.array(z.object({ tag: z.string(), count: z.number().int() })),
  prayerNotes: z.array(z.object({ groupName: z.string(), date: z.string(), notes: z.string() })),
  upcomingBirthdays: z.array(
    z.object({
      memberId: z.string().uuid(),
      name: z.string(),
      photoUrl: z.string(),
      dateOfBirth: z.string(),
      daysUntil: z.number().int(),
    }),
  ),
  membersWithoutGroup: z.array(
    z.object({ memberId: z.string().uuid(), name: z.string(), photoUrl: z.string() }),
  ),
  attendanceAlerts: z.array(
    z.object({
      memberId: z.string().uuid(),
      name: z.string(),
      photoUrl: z.string(),
      groupId: z.string().uuid(),
      groupName: z.string(),
      missedMeetings: z.number().int(),
    }),
  ),
}) satisfies z.ZodType<DashboardResponse>

export const telegramLinkStatusResponseSchema = z.discriminatedUnion("linked", [
  z.object({ linked: z.literal(true), telegramUsername: z.string().nullable() }),
  z.object({
    linked: z.literal(false),
    disconnected: z.boolean().describe("True when the previous link ended because the user blocked the bot"),
    code: z.string().describe("One-time code; send it as /link <code> or open t.me/<bot>?start=<code>"),
    expiresAt: z.string(),
    botConfigured: z.boolean(),
    botUsername: z.string().nullable(),
  }),
]) satisfies z.ZodType<TelegramLinkStatusResponse>

const careRequestUserRefSchema = z.object({ id: z.string().uuid(), name: z.string() })

export const careRequestResponseSchema = z.object({
  id: z.string().uuid(),
  memberId: z.string().uuid(),
  memberName: z.string(),
  type: careRequestTypeSchema,
  body: z.string(),
  status: careRequestStatusSchema,
  source: careRequestSourceSchema,
  submittedBy: careRequestUserRefSchema.nullable(),
  assignedTo: careRequestUserRefSchema.nullable(),
  dueAt: z.string().nullable().describe("YYYY-MM-DD"),
  overdue: z.boolean(),
  closedAt: z.string().nullable().describe("ISO 8601 timestamp"),
  closedBy: careRequestUserRefSchema.nullable(),
  closeNote: z.string().nullable(),
  createdAt: z.string().describe("ISO 8601 timestamp"),
  updatedAt: z.string().describe("ISO 8601 timestamp"),
}) satisfies z.ZodType<CareRequestResponse>

export const careRequestAssigneeResponseSchema = careRequestUserRefSchema satisfies z.ZodType<CareRequestAssigneeResponse>

export const pastoralNoteResponseSchema = z.object({
  id: z.string().uuid(),
  memberId: z.string().uuid(),
  body: z.string(),
  source: pastoralNoteSourceSchema,
  author: z.object({ id: z.string().uuid(), name: z.string() }).nullable().describe("null when the author's account was deleted"),
  createdAt: z.string().describe("ISO 8601 timestamp"),
  updatedAt: z.string().describe("ISO 8601 timestamp"),
  canEdit: z.boolean().describe("Caller may edit (author only)"),
  canDelete: z.boolean().describe("Caller may delete (author or org admin)"),
}) satisfies z.ZodType<PastoralNoteResponse>

const journeyUserRefSchema = z.object({ id: z.string().uuid(), name: z.string() })

export const courseResponseSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  kind: courseKindSchema,
  enrollmentCount: z.number().int(),
}) satisfies z.ZodType<CourseResponse>

export const milestoneResponseSchema = z.object({
  id: z.string().uuid(),
  memberId: z.string().uuid(),
  type: milestoneTypeSchema,
  achievedAt: z.string().describe("ISO date (YYYY-MM-DD)"),
  note: z.string().nullable(),
  recordedBy: journeyUserRefSchema.nullable(),
  createdAt: z.string().describe("ISO 8601 timestamp"),
}) satisfies z.ZodType<MilestoneResponse>

export const enrollmentResponseSchema = z.object({
  id: z.string().uuid(),
  memberId: z.string().uuid(),
  course: z.object({ id: z.string().uuid(), name: z.string(), kind: courseKindSchema }),
  status: enrollmentStatusSchema,
  startedAt: z.string().describe("ISO date (YYYY-MM-DD)"),
  completedAt: z.string().nullable().describe("ISO date (YYYY-MM-DD)"),
}) satisfies z.ZodType<EnrollmentResponse>

export const leadershipAssessmentResponseSchema = z.object({
  id: z.string().uuid(),
  memberId: z.string().uuid(),
  level: leadershipLevelSchema,
  targetRole: leadershipTargetRoleSchema,
  note: z.string().nullable(),
  assessedBy: journeyUserRefSchema.nullable(),
  assessedAt: z.string().describe("ISO 8601 timestamp"),
}) satisfies z.ZodType<LeadershipAssessmentResponse>

export const memberStageAssignmentResponseSchema = z.object({
  stageId: z.string(),
  name: z.string(),
  assignedAt: z.string(),
}) satisfies z.ZodType<MemberStageAssignmentResponse>

export const memberJourneyResponseSchema = z.object({
  stages: z.array(memberStageAssignmentResponseSchema).describe("Manual stage assignments, oldest first"),
  milestones: z.array(milestoneResponseSchema),
  enrollments: z.array(enrollmentResponseSchema),
  assessments: z
    .array(leadershipAssessmentResponseSchema)
    .describe("Newest first; the first entry is the current assessment"),
}) satisfies z.ZodType<MemberJourneyResponse>

export const pipelineRowResponseSchema = z.object({
  memberId: z.string().uuid(),
  memberName: z.string(),
  tags: z.array(z.string()),
  stage: pipelineStageSchema,
  daysSince: z.number().int().nullable().describe("Days since joining (follow-up) or since course completion (readiness)"),
  courseName: z.string().nullable().describe("The completed prep course, for baptism/sidi readiness"),
  leadership: z
    .object({ level: leadershipLevelSchema, targetRole: leadershipTargetRoleSchema })
    .nullable(),
}) satisfies z.ZodType<PipelineRowResponse>

export const journeyStageResponseSchema = z.object({
  id: z.string().uuid(), name: z.string(), description: z.string().nullable(),
  rule: journeyStageRuleSchema, reminderDays: z.number().int(), courseKind: courseKindSchema.nullable(),
  sortOrder: z.number().int(), active: z.boolean(),
}) satisfies z.ZodType<JourneyStageResponse>

export const organizationInviteResponseSchema = z.object({
  id: z.string().uuid(), email: z.string().email(), url: z.string().url(), expiresAt: z.string(),
}) satisfies z.ZodType<OrganizationInviteResponse>

export const digestPreferencesResponseSchema = digestPreferencesSchema satisfies z.ZodType<DigestPreferencesResponse>

export const digestPreviewResponseSchema = z.object({
  kind: z.enum(["personal", "admin"]),
  empty: z.boolean().describe("True when there is nothing to report, so no message would be sent"),
  subject: z.string(),
  text: z.string(),
}) satisfies z.ZodType<DigestPreviewResponse>

export const notificationItemResponseSchema = z.object({
  id: z.string().uuid(),
  typeKey: z.string(),
  category: z.enum(NOTIFICATION_CATEGORIES),
  title: z.string(),
  body: z.string(),
  link: z.string().nullable().describe("Path inside the web app; null when there is no subject to open"),
  readAt: z.string().nullable(),
  createdAt: z.string(),
}) satisfies z.ZodType<NotificationItemResponse>

export const notificationListResponseSchema = z.object({
  items: z.array(notificationItemResponseSchema),
  nextCursor: z.string().nullable().describe("Pass as `cursor` to get the next (older) page; null on the last page"),
}) satisfies z.ZodType<NotificationListResponse>

export const notificationUnreadCountResponseSchema = z.object({
  count: z.number().int(),
}) satisfies z.ZodType<NotificationUnreadCountResponse>

export const notificationReadAllResponseSchema = z.object({
  updated: z.number().int(),
}) satisfies z.ZodType<NotificationReadAllResponse>

export const notificationUnsubscribePreviewResponseSchema = z.object({
  category: z.enum(NOTIFICATION_CATEGORIES),
}) satisfies z.ZodType<NotificationUnsubscribePreviewResponse>

const notificationCellSchema = z.object({
  enabled: z.boolean(),
  locked: z.boolean().describe("Locked cells can't be changed (e.g. in-app, security email)"),
})

export const notificationPreferencesResponseSchema = z.object({
  categories: z.array(
    z.object({
      category: z.enum(NOTIFICATION_CATEGORIES),
      cells: z.object({ inapp: notificationCellSchema, email: notificationCellSchema, telegram: notificationCellSchema }),
    }),
  ),
  channels: z.object({
    email: z.object({ state: z.enum(["connected", "bounced"]), address: z.string() }),
    telegram: z.object({ state: z.enum(["connected", "not_connected", "disconnected"]) }),
  }),
}) satisfies z.ZodType<NotificationPreferencesResponse>

export const authConfigResponseSchema = z.object({
  googleSignIn: z.boolean().describe("True when the server has a Google OAuth client configured"),
}) satisfies z.ZodType<AuthConfigResponse>

export const googleCalendarStatusResponseSchema = z.object({
  configured: z.boolean(),
  connected: z.boolean(),
  googleEmail: z.string().nullable(),
  syncEvents: z.boolean(),
  syncRooms: z.boolean(),
  syncAssets: z.boolean(),
  lastError: z.string().nullable(),
  needsReconnect: z.boolean().describe("Google access was revoked; the admin must reconnect"),
  lastSyncedAt: z.string().nullable(),
}) satisfies z.ZodType<GoogleCalendarStatusResponse>

export const googleConnectUrlResponseSchema = z.object({
  url: z.string().describe("Google consent URL to send the browser to"),
}) satisfies z.ZodType<GoogleConnectUrlResponse>

export const aiProviderResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  baseUrl: z.string(),
  apiKeyLast4: z.string().describe("Last four characters of the API key; the key itself is never returned"),
  enabled: z.boolean(),
  createdAt: z.string(),
}) satisfies z.ZodType<AiProviderResponse>

export const aiProviderTestResponseSchema = z.object({
  ok: z.boolean(),
  httpStatus: z.number().int().nullable(),
  error: z.string().nullable(),
}) satisfies z.ZodType<AiProviderTestResponse>

export const aiCatalogResponseSchema = z.object({
  models: z.array(z.object({
    modelId: z.string(),
    inputPricePerMtok: z.number().nullable().describe("USD per 1M input tokens"),
    outputPricePerMtok: z.number().nullable().describe("USD per 1M output tokens"),
  })),
}) satisfies z.ZodType<AiCatalogResponse>

export const aiModelResponseSchema = z.object({
  id: z.string(),
  providerId: z.string(),
  providerName: z.string(),
  modelId: z.string(),
  label: z.string().nullable(),
  inputPricePerMtok: z.number().nullable(),
  outputPricePerMtok: z.number().nullable(),
  enabled: z.boolean(),
  fallbackPosition: z.number().int().nullable().describe("0-based place in the fallback order; null when not in it"),
}) satisfies z.ZodType<AiModelResponse>

export const aiFallbackResponseSchema = z.object({
  profileName: z.string(),
  models: z.array(aiModelResponseSchema),
}) satisfies z.ZodType<AiFallbackResponse>

export const aiUsageRowSchema = z.object({
  key: z.string(),
  label: z.string(),
  calls: z.number().int(),
  errors: z.number().int(),
  inputTokens: z.number().int(),
  outputTokens: z.number().int(),
  costUsd: z.number(),
  unpricedCalls: z.number().int().describe("Successful calls with no known cost, not included in costUsd"),
  avgLatencyMs: z.number().int(),
}) satisfies z.ZodType<AiUsageRow>

export const aiUsageResponseSchema = z.object({
  from: z.string(),
  to: z.string(),
  rows: z.array(aiUsageRowSchema),
}) satisfies z.ZodType<AiUsageResponse>

export const aiOrgUsageResponseSchema = z.object({
  from: z.string(),
  to: z.string(),
  orgId: z.string(),
  orgName: z.string(),
  byUser: z.array(aiUsageRowSchema),
  byModel: z.array(aiUsageRowSchema),
}) satisfies z.ZodType<AiOrgUsageResponse>

export const healthResponseSchema = z.object({ status: z.literal("ok") }) satisfies z.ZodType<HealthResponse>
