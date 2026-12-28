import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type {
  AiCatalogResponse,
  AiFallbackResponse,
  AiModelCreateInput,
  AiModelResponse,
  AiModelUpdateInput,
  AiOrgUsageResponse,
  AiProviderCreateInput,
  AiProviderResponse,
  AiProviderTestResponse,
  AiProviderUpdateInput,
  AiUsageResponse,
  AuthConfigResponse,
  GoogleCalendarSettingsInput,
  GoogleCalendarStatusResponse,
  GoogleConnectUrlResponse,
  NotificationCategory,
  NotificationItemResponse,
  NotificationListResponse,
  NotificationPreferencesResponse,
  NotificationPreferenceUpdateInput,
  NotificationReadAllResponse,
  NotificationUnsubscribePreviewResponse,
  NotificationUnreadCountResponse,
  ChangePasswordInput,
  MeResponse,
  UpdateLocaleInput,
  UpdateProfileInput,
  AttendanceHeatmapResponse,
  CareRequestAssigneeResponse,
  CareRequestCloseInput,
  CareRequestCreateInput,
  CareRequestResponse,
  CareRequestStatus,
  CareRequestType,
  CareRequestUpdateInput,
  PastoralNoteResponse,
  DigestPreferencesInput,
  DigestPreferencesResponse,
  DigestPreviewResponse,
  CourseCreateInput,
  CourseResponse,
  CourseUpdateInput,
  EnrollmentCreateInput,
  EnrollmentResponse,
  EnrollmentUpdateInput,
  LeadershipAssessmentCreateInput,
  LeadershipAssessmentResponse,
  MemberJourneyResponse,
  MilestoneCreateInput,
  MilestoneResponse,
  PipelineRowResponse,
  JourneyStageResponse,
  JourneyStageCreateInput,
  JourneyStageUpdateInput,
  DashboardResponse,
  AssetCreateInput,
  AssetResponse,
  AssetUpdateInput,
  BookingCreateInput,
  BookingResponse,
  BookingUpdateInput,
  EventCreateInput,
  EventResponse,
  EventUpdateInput,
  GroupCreateInput,
  GroupDetailResponse,
  GroupSummaryResponse,
  GroupUpdateInput,
  InstanceTypeCreateInput,
  InstanceTypeResponse,
  InstanceTypeUpdateInput,
  InviteCreateInput,
  InviteResponse,
  MemberCreateInput,
  MemberDetailResponse,
  MemberImportInput,
  MemberImportResult,
  MemberResponse,
  MemberUpdateInput,
  RoleAssignmentCreateInput,
  RoleAssignmentResponse,
  RosterAssignmentPublicResponse,
  RosterLinkResponse,
  RosterNotifyInput,
  RosterNotifyResponse,
  RosterRespondInput,
  RoleCreateInput,
  RoleResponse,
  RoleTemplateCreateInput,
  RoleTemplateResponse,
  RoleTemplateUpdateInput,
  RoleUpdateInput,
  RoomCreateInput,
  RoomResponse,
  RoomUpdateInput,
  ScheduleEventCreateInput,
  ScheduleEventDetailResponse,
  ScheduleEventUpdateInput,
  ServiceInstanceCreateInput,
  ServiceInstanceResponse,
  SessionCreateInput,
  SessionResponse,
  SessionUpdateInput,
  TagCreateInput,
  TagResponse,
  TagUpdateInput,
  TeamMemberResponse,
  TelegramLinkStatusResponse,
} from "@gembala/shared"
import { apiFetch } from "./api"

// --- reads -----------------------------------------------------------------

export function useDashboard() {
  return useQuery({
    queryKey: ["dashboard"],
    queryFn: () => apiFetch<DashboardResponse>("/dashboard"),
  })
}

export function useMembers() {
  return useQuery({
    queryKey: ["members"],
    queryFn: () => apiFetch<MemberResponse[]>("/members"),
  })
}

export function useMember(id: string | null) {
  return useQuery({
    queryKey: ["members", id],
    queryFn: () => apiFetch<MemberDetailResponse>(`/members/${id}`),
    enabled: Boolean(id),
  })
}

export function useGroups() {
  return useQuery({
    queryKey: ["groups"],
    queryFn: () => apiFetch<GroupSummaryResponse[]>("/groups"),
  })
}

export function useAttendanceHeatmap() {
  return useQuery({
    queryKey: ["groups", "attendance-heatmap"],
    queryFn: () => apiFetch<AttendanceHeatmapResponse>("/groups/attendance-heatmap"),
  })
}

export function useGroup(id: string | undefined) {
  return useQuery({
    queryKey: ["groups", id],
    queryFn: () => apiFetch<GroupDetailResponse>(`/groups/${id}`),
    enabled: Boolean(id),
    retry: (failureCount, error) =>
      failureCount < 2 && !(error instanceof Error && "status" in error),
  })
}

export function useTags() {
  return useQuery({
    queryKey: ["tags"],
    queryFn: () => apiFetch<TagResponse[]>("/tags"),
  })
}

export function useRooms() {
  return useQuery({
    queryKey: ["rooms"],
    queryFn: () => apiFetch<RoomResponse[]>("/rooms"),
  })
}

export function useAssets() {
  return useQuery({
    queryKey: ["assets"],
    queryFn: () => apiFetch<AssetResponse[]>("/assets"),
  })
}

export function useBookings() {
  return useQuery({
    queryKey: ["bookings"],
    queryFn: () => apiFetch<BookingResponse[]>("/bookings"),
  })
}

export function useEvents() {
  return useQuery({
    queryKey: ["events"],
    queryFn: () => apiFetch<EventResponse[]>("/events"),
  })
}

export function useInstanceTypes() {
  return useQuery({
    queryKey: ["instance-types"],
    queryFn: () => apiFetch<InstanceTypeResponse[]>("/scheduling/instance-types"),
  })
}

export function useRoleTemplates() {
  return useQuery({
    queryKey: ["role-templates"],
    queryFn: () => apiFetch<RoleTemplateResponse[]>("/scheduling/role-templates"),
  })
}

export function useScheduleEvents() {
  return useQuery({
    queryKey: ["schedule-events"],
    queryFn: () => apiFetch<ScheduleEventDetailResponse[]>("/scheduling/events"),
  })
}

export function useInvites() {
  return useQuery({
    queryKey: ["invites"],
    queryFn: () => apiFetch<InviteResponse[]>("/invites"),
  })
}

export function useTelegramLink() {
  return useQuery({
    queryKey: ["telegram-link"],
    queryFn: () => apiFetch<TelegramLinkStatusResponse>("/telegram/link"),
  })
}

export type CareRequestFilters = {
  status?: CareRequestStatus
  type?: CareRequestType
  memberId?: string
  assignedToUserId?: string // user id or "me"
  overdue?: boolean
}

export function useCareRequestAssignees(memberId: string) {
  return useQuery({
    queryKey: ["care-request-assignees", memberId],
    queryFn: () => apiFetch<CareRequestAssigneeResponse[]>(`/care-requests/assignees?memberId=${memberId}`),
    enabled: Boolean(memberId),
  })
}

export function useDigestPreferences() {
  return useQuery({
    queryKey: ["digest", "preferences"],
    queryFn: () => apiFetch<DigestPreferencesResponse>("/digest/preferences"),
  })
}

export function useSaveDigestPreferences() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: DigestPreferencesInput) =>
      apiFetch<DigestPreferencesResponse>("/digest/preferences", { method: "PUT", body: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["digest"] }),
  })
}

export function useDigestPreview(enabled: boolean) {
  return useQuery({
    queryKey: ["digest", "preview"],
    queryFn: () => apiFetch<DigestPreviewResponse>("/digest/preview"),
    enabled,
  })
}

export function useCareRequests(filters: CareRequestFilters = {}, enabled = true) {
  const params = new URLSearchParams()
  if (filters.status) params.set("status", filters.status)
  if (filters.type) params.set("type", filters.type)
  if (filters.memberId) params.set("memberId", filters.memberId)
  if (filters.assignedToUserId) params.set("assignedToUserId", filters.assignedToUserId)
  if (filters.overdue) params.set("overdue", "true")
  const qs = params.toString()
  return useQuery({
    queryKey: ["care-requests", filters],
    queryFn: () => apiFetch<CareRequestResponse[]>(`/care-requests${qs ? `?${qs}` : ""}`),
    enabled,
  })
}

// --- writes ----------------------------------------------------------------

export function useCreateMember() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: MemberCreateInput) =>
      apiFetch<MemberResponse>("/members", { method: "POST", body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["members"] })
      void qc.invalidateQueries({ queryKey: ["dashboard"] })
      void qc.invalidateQueries({ queryKey: ["tags"] })
    },
  })
}

export function useImportMembers() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: MemberImportInput) =>
      apiFetch<MemberImportResult>("/members/import", { method: "POST", body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["members"] })
      void qc.invalidateQueries({ queryKey: ["dashboard"] })
      void qc.invalidateQueries({ queryKey: ["tags"] })
    },
  })
}

export function useUpdateMember() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: MemberUpdateInput & { id: string }) =>
      apiFetch<MemberResponse>(`/members/${id}`, { method: "PATCH", body: input }),
    onSuccess: (_data, { id }) => {
      void qc.invalidateQueries({ queryKey: ["members"] })
      void qc.invalidateQueries({ queryKey: ["members", id] })
      void qc.invalidateQueries({ queryKey: ["dashboard"] })
      void qc.invalidateQueries({ queryKey: ["tags"] })
    },
  })
}

export function useCreateGroup() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: GroupCreateInput) =>
      apiFetch<GroupSummaryResponse>("/groups", { method: "POST", body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["groups"] })
      void qc.invalidateQueries({ queryKey: ["dashboard"] })
    },
  })
}

export function useUpdateGroup() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: GroupUpdateInput & { id: string }) =>
      apiFetch<GroupSummaryResponse>(`/groups/${id}`, { method: "PATCH", body: input }),
    onSuccess: (_data, { id }) => {
      void qc.invalidateQueries({ queryKey: ["groups"] })
      void qc.invalidateQueries({ queryKey: ["groups", id] })
      void qc.invalidateQueries({ queryKey: ["dashboard"] })
    },
  })
}

export function useLogAttendance(groupId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: SessionCreateInput) =>
      apiFetch<SessionResponse>(`/groups/${groupId}/sessions`, { method: "POST", body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["groups"] })
      void qc.invalidateQueries({ queryKey: ["dashboard"] })
    },
  })
}

// ["groups"] is a prefix of the group detail and attendance heatmap keys, so
// this refreshes the list, the detail page and the heatmap together.
export function useUpdateSession(groupId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ sessionId, ...input }: SessionUpdateInput & { sessionId: string }) =>
      apiFetch<SessionResponse>(`/groups/${groupId}/sessions/${sessionId}`, { method: "PATCH", body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["groups"] })
      void qc.invalidateQueries({ queryKey: ["dashboard"] })
    },
  })
}

export function useDeleteSession(groupId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (sessionId: string) =>
      apiFetch<void>(`/groups/${groupId}/sessions/${sessionId}`, { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["groups"] })
      void qc.invalidateQueries({ queryKey: ["dashboard"] })
    },
  })
}

export function useCreateRoom() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: RoomCreateInput) =>
      apiFetch<RoomResponse>("/rooms", { method: "POST", body: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["rooms"] }),
  })
}

export function useUpdateRoom() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: RoomUpdateInput & { id: string }) =>
      apiFetch<RoomResponse>(`/rooms/${id}`, { method: "PATCH", body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["rooms"] })
      void qc.invalidateQueries({ queryKey: ["events"] })
      void qc.invalidateQueries({ queryKey: ["bookings"] })
    },
  })
}

export function useDeleteRoom() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/rooms/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["rooms"] })
      void qc.invalidateQueries({ queryKey: ["events"] })
    },
  })
}

export function useCreateAsset() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: AssetCreateInput) =>
      apiFetch<AssetResponse>("/assets", { method: "POST", body: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["assets"] }),
  })
}

export function useUpdateAsset() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: AssetUpdateInput & { id: string }) =>
      apiFetch<AssetResponse>(`/assets/${id}`, { method: "PATCH", body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["assets"] })
      void qc.invalidateQueries({ queryKey: ["events"] })
      void qc.invalidateQueries({ queryKey: ["bookings"] })
    },
  })
}

export function useDeleteAsset() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/assets/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["assets"] }),
  })
}

export function useCreateBooking() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: BookingCreateInput) =>
      apiFetch<BookingResponse>("/bookings", { method: "POST", body: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["bookings"] }),
  })
}

export function useUpdateBooking() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: BookingUpdateInput & { id: string }) =>
      apiFetch<BookingResponse>(`/bookings/${id}`, { method: "PATCH", body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["bookings"] })
      void qc.invalidateQueries({ queryKey: ["events"] })
    },
  })
}

export function useDeleteBooking() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/bookings/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["bookings"] })
      void qc.invalidateQueries({ queryKey: ["events"] })
    },
  })
}

export function useCreateEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: EventCreateInput) =>
      apiFetch<EventResponse>("/events", { method: "POST", body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["events"] })
      void qc.invalidateQueries({ queryKey: ["bookings"] })
    },
  })
}

export function useUpdateEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: EventUpdateInput & { id: string }) =>
      apiFetch<EventResponse>(`/events/${id}`, { method: "PATCH", body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["events"] })
      void qc.invalidateQueries({ queryKey: ["bookings"] })
    },
  })
}

export function useDeleteEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/events/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["events"] })
      void qc.invalidateQueries({ queryKey: ["bookings"] })
    },
  })
}

export function useCreateInstanceType() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: InstanceTypeCreateInput) =>
      apiFetch<InstanceTypeResponse>("/scheduling/instance-types", { method: "POST", body: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["instance-types"] }),
  })
}

export function useUpdateInstanceType() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: InstanceTypeUpdateInput & { id: string }) =>
      apiFetch<InstanceTypeResponse>(`/scheduling/instance-types/${id}`, {
        method: "PATCH",
        body: input,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["instance-types"] })
      void qc.invalidateQueries({ queryKey: ["schedule-events"] })
    },
  })
}

export function useDeleteInstanceType() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/scheduling/instance-types/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["instance-types"] })
      void qc.invalidateQueries({ queryKey: ["schedule-events"] })
    },
  })
}

export function useCreateRoleTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: RoleTemplateCreateInput) =>
      apiFetch<RoleTemplateResponse>("/scheduling/role-templates", { method: "POST", body: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["role-templates"] }),
  })
}

export function useUpdateRoleTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: RoleTemplateUpdateInput & { id: string }) =>
      apiFetch<RoleTemplateResponse>(`/scheduling/role-templates/${id}`, {
        method: "PATCH",
        body: input,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["role-templates"] })
      void qc.invalidateQueries({ queryKey: ["schedule-events"] })
    },
  })
}

export function useDeleteRoleTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/scheduling/role-templates/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["role-templates"] })
      void qc.invalidateQueries({ queryKey: ["schedule-events"] })
    },
  })
}

export function useCreateScheduleEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: ScheduleEventCreateInput) =>
      apiFetch<ScheduleEventDetailResponse>("/scheduling/events", { method: "POST", body: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["schedule-events"] }),
  })
}

export function useUpdateScheduleEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: ScheduleEventUpdateInput & { id: string }) =>
      apiFetch<ScheduleEventDetailResponse>(`/scheduling/events/${id}`, {
        method: "PATCH",
        body: input,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["schedule-events"] }),
  })
}

export function useDeleteScheduleEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/scheduling/events/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["schedule-events"] }),
  })
}

export function useCreateServiceInstance() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ eventId, ...input }: ServiceInstanceCreateInput & { eventId: string }) =>
      apiFetch<ServiceInstanceResponse>(`/scheduling/events/${eventId}/instances`, {
        method: "POST",
        body: input,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["schedule-events"] }),
  })
}

export function useDeleteServiceInstance() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (instanceId: string) =>
      apiFetch<void>(`/scheduling/instances/${instanceId}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["schedule-events"] }),
  })
}

export function useCreateRoleAssignment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ instanceId, ...input }: RoleAssignmentCreateInput & { instanceId: string }) =>
      apiFetch<RoleAssignmentResponse>(`/scheduling/instances/${instanceId}/assignments`, {
        method: "POST",
        body: input,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["schedule-events"] }),
  })
}

export function useUpdateRoleAssignment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ assignmentId, ...input }: RoleAssignmentCreateInput & { assignmentId: string }) =>
      apiFetch<RoleAssignmentResponse>(`/scheduling/assignments/${assignmentId}`, {
        method: "PATCH",
        body: input,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["schedule-events"] }),
  })
}

export function useDeleteRoleAssignment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (assignmentId: string) =>
      apiFetch<void>(`/scheduling/assignments/${assignmentId}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["schedule-events"] }),
  })
}

export function useRosterLink() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (assignmentId: string) =>
      apiFetch<RosterLinkResponse>(`/scheduling/assignments/${assignmentId}/link`, { method: "POST" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["schedule-events"] }),
  })
}

export function useNotifyRosterAssignment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ assignmentId, ...input }: RosterNotifyInput & { assignmentId: string }) =>
      apiFetch<RosterNotifyResponse>(`/scheduling/assignments/${assignmentId}/notify`, { method: "POST", body: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["schedule-events"] }),
  })
}

// Public (no login): the signed token in the link is the credential.
export function useRosterResponse(token: string) {
  return useQuery({
    queryKey: ["roster-response", token],
    queryFn: () => apiFetch<RosterAssignmentPublicResponse>(`/roster-response?token=${encodeURIComponent(token)}`),
    enabled: token.length > 0,
    retry: false,
  })
}

export function useRespondRoster(token: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: RosterRespondInput) =>
      apiFetch<RosterAssignmentPublicResponse>(`/roster-response?token=${encodeURIComponent(token)}`, { method: "POST", body: input }),
    onSuccess: (view) => qc.setQueryData(["roster-response", token], view),
  })
}

export function useCreateTag() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: TagCreateInput) =>
      apiFetch<TagResponse>("/tags", { method: "POST", body: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["tags"] }),
  })
}

export function useUpdateTag() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ name, ...input }: TagUpdateInput & { name: string }) =>
      apiFetch<void>(`/tags/${name}`, { method: "PATCH", body: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["tags"] }),
  })
}

export function useDeleteTag() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => apiFetch<void>(`/tags/${name}`, { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["tags"] })
      void qc.invalidateQueries({ queryKey: ["members"] })
    },
  })
}

export function useRoles() {
  return useQuery({
    queryKey: ["roles"],
    queryFn: () => apiFetch<RoleResponse[]>("/roles"),
  })
}

export function useCreateRole() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: RoleCreateInput) =>
      apiFetch<RoleResponse>("/roles", { method: "POST", body: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["roles"] }),
  })
}

export function useUpdateRole() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: RoleUpdateInput & { id: string }) =>
      apiFetch<RoleResponse>(`/roles/${id}`, { method: "PATCH", body: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["roles"] }),
  })
}

export function useDeleteRole() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/roles/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["roles"] }),
  })
}

export function useTeam() {
  return useQuery({
    queryKey: ["team"],
    queryFn: () => apiFetch<TeamMemberResponse[]>("/team"),
  })
}

export function useUpdateMembershipRoles() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ membershipId, roleIds }: { membershipId: string; roleIds: string[] }) =>
      apiFetch<void>(`/team/${membershipId}/roles`, { method: "PUT", body: { roleIds } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["team"] }),
  })
}

export function useAssignableRoles() {
  return useQuery({
    queryKey: ["roles", "assignable"],
    queryFn: () => apiFetch<RoleResponse[]>("/roles/assignable"),
  })
}

export function useCreateInvite() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: InviteCreateInput) =>
      apiFetch<InviteResponse>("/invites", { method: "POST", body: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["invites"] }),
  })
}

export function useRevokeInvite() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/invites/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["invites"] }),
  })
}

export function useAuthConfig() {
  return useQuery({
    queryKey: ["auth-config"],
    queryFn: () => apiFetch<AuthConfigResponse>("/auth/config"),
    staleTime: Infinity,
  })
}

export function useGoogleCalendar() {
  return useQuery({
    queryKey: ["google-calendar"],
    queryFn: () => apiFetch<GoogleCalendarStatusResponse>("/google-calendar"),
  })
}

export function useConnectGoogleCalendar() {
  return useMutation({
    mutationFn: () => apiFetch<GoogleConnectUrlResponse>("/google-calendar/connect", { method: "POST" }),
  })
}

export function useUpdateGoogleCalendar() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: GoogleCalendarSettingsInput) =>
      apiFetch<GoogleCalendarStatusResponse>("/google-calendar", { method: "PATCH", body: input }),
    onSuccess: (status) => qc.setQueryData(["google-calendar"], status),
  })
}

export function useSyncGoogleCalendar() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => apiFetch<GoogleCalendarStatusResponse>("/google-calendar/sync", { method: "POST" }),
    onSuccess: (status) => qc.setQueryData(["google-calendar"], status),
  })
}

export function useDisconnectGoogleCalendar() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => apiFetch<void>("/google-calendar", { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["google-calendar"] }),
  })
}

export function useUnlinkTelegram() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => apiFetch<void>("/telegram/link", { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["telegram-link"] }),
  })
}

export function useUpdateProfile() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: UpdateProfileInput) =>
      apiFetch<MeResponse>("/auth/profile", { method: "PATCH", body: input }),
    onSuccess: (me) => qc.setQueryData(["me"], me),
  })
}

export function useUpdateLocale() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: UpdateLocaleInput) =>
      apiFetch<void>("/auth/locale", { method: "PUT", body: input }),
    // the digest preferences form shows the same stored language
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["digest", "preferences"] }),
  })
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (input: ChangePasswordInput) =>
      apiFetch<void>("/auth/change-password", { method: "POST", body: input }),
  })
}

export function useCreateCareRequest() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: CareRequestCreateInput) =>
      apiFetch<CareRequestResponse>("/care-requests", { method: "POST", body: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["care-requests"] }),
  })
}

export function useUpdateCareRequest() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: CareRequestUpdateInput & { id: string }) =>
      apiFetch<CareRequestResponse>(`/care-requests/${id}`, { method: "PATCH", body: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["care-requests"] }),
  })
}

export function useCloseCareRequest() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: CareRequestCloseInput & { id: string }) =>
      apiFetch<CareRequestResponse>(`/care-requests/${id}/close`, { method: "POST", body: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["care-requests"] }),
  })
}

export function useReopenCareRequest() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<CareRequestResponse>(`/care-requests/${id}/reopen`, { method: "POST" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["care-requests"] }),
  })
}

export function useDeleteCareRequest() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/care-requests/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["care-requests"] }),
  })
}

// --- pastoral notes (private: author + org admins only) --------------------

export function useMemberPastoralNotes(memberId: string, enabled = true) {
  return useQuery({
    queryKey: ["pastoral-notes", memberId],
    queryFn: () => apiFetch<PastoralNoteResponse[]>(`/members/${memberId}/notes`),
    enabled,
  })
}

export function useCreatePastoralNote(memberId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: string) =>
      apiFetch<PastoralNoteResponse>(`/members/${memberId}/notes`, { method: "POST", body: { body } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["pastoral-notes", memberId] }),
  })
}

export function useUpdatePastoralNote(memberId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) =>
      apiFetch<PastoralNoteResponse>(`/notes/${id}`, { method: "PATCH", body: { body } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["pastoral-notes", memberId] }),
  })
}

export function useDeletePastoralNote(memberId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/notes/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["pastoral-notes", memberId] }),
  })
}

// --- journey (milestones, courses, leadership) -----------------------------

export function useMemberJourney(memberId: string, enabled = true) {
  return useQuery({
    queryKey: ["journey", "member", memberId],
    queryFn: () => apiFetch<MemberJourneyResponse>(`/members/${memberId}/journey`),
    enabled,
  })
}

export function usePipeline(stage: string) {
  const params = new URLSearchParams({ stage })
  return useQuery({
    queryKey: ["journey", "pipeline", stage],
    queryFn: () => apiFetch<PipelineRowResponse[]>(`/journey/pipeline?${params.toString()}`),
    enabled: Boolean(stage),
  })
}

export function useJourneyStages() {
  return useQuery({ queryKey: ["journey", "stages"], queryFn: () => apiFetch<JourneyStageResponse[]>("/journey/stages") })
}

export function useCreateJourneyStage() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (input: JourneyStageCreateInput) => apiFetch<JourneyStageResponse>("/journey/stages", { method: "POST", body: input }), onSuccess: () => void qc.invalidateQueries({ queryKey: ["journey"] }) })
}

export function useUpdateJourneyStage() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: ({ id, ...input }: JourneyStageUpdateInput & { id: string }) => apiFetch<JourneyStageResponse>(`/journey/stages/${id}`, { method: "PATCH", body: input }), onSuccess: () => void qc.invalidateQueries({ queryKey: ["journey"] }) })
}

export function useDeleteJourneyStage() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (id: string) => apiFetch<void>(`/journey/stages/${id}`, { method: "DELETE" }), onSuccess: () => void qc.invalidateQueries({ queryKey: ["journey"] }) })
}

export function useAssignJourneyStage() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: ({ stageId, memberId }: { stageId: string; memberId: string }) => apiFetch<void>(`/journey/stages/${stageId}/assignments`, { method: "POST", body: { memberId } }), onSuccess: () => void qc.invalidateQueries({ queryKey: ["journey"] }) })
}

export function useUnassignJourneyStage() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: ({ stageId, memberId }: { stageId: string; memberId: string }) => apiFetch<void>(`/journey/stages/${stageId}/assignments/${memberId}`, { method: "DELETE" }), onSuccess: () => void qc.invalidateQueries({ queryKey: ["journey"] }) })
}

export function useCourses(enabled = true) {
  return useQuery({
    queryKey: ["courses"],
    queryFn: () => apiFetch<CourseResponse[]>("/courses"),
    enabled,
  })
}

// Journey writes change pipeline lists and, for baptism milestones, the
// member's own baptism fields — so they invalidate all three caches.
function useInvalidateJourney() {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: ["journey"] })
    void qc.invalidateQueries({ queryKey: ["members"] })
    void qc.invalidateQueries({ queryKey: ["courses"] })
  }
}

export function useAddMilestone() {
  const invalidate = useInvalidateJourney()
  return useMutation({
    mutationFn: ({ memberId, ...input }: MilestoneCreateInput & { memberId: string }) =>
      apiFetch<MilestoneResponse>(`/members/${memberId}/milestones`, { method: "POST", body: input }),
    onSuccess: invalidate,
  })
}

export function useDeleteMilestone() {
  const invalidate = useInvalidateJourney()
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/milestones/${id}`, { method: "DELETE" }),
    onSuccess: invalidate,
  })
}

export function useEnrollMember() {
  const invalidate = useInvalidateJourney()
  return useMutation({
    mutationFn: ({ memberId, ...input }: EnrollmentCreateInput & { memberId: string }) =>
      apiFetch<EnrollmentResponse>(`/members/${memberId}/enrollments`, { method: "POST", body: input }),
    onSuccess: invalidate,
  })
}

export function useUpdateEnrollment() {
  const invalidate = useInvalidateJourney()
  return useMutation({
    mutationFn: ({ id, ...input }: EnrollmentUpdateInput & { id: string }) =>
      apiFetch<EnrollmentResponse>(`/enrollments/${id}`, { method: "PATCH", body: input }),
    onSuccess: invalidate,
  })
}

export function useAddLeadershipAssessment() {
  const invalidate = useInvalidateJourney()
  return useMutation({
    mutationFn: ({ memberId, ...input }: LeadershipAssessmentCreateInput & { memberId: string }) =>
      apiFetch<LeadershipAssessmentResponse>(`/members/${memberId}/leadership-assessments`, {
        method: "POST",
        body: input,
      }),
    onSuccess: invalidate,
  })
}

export function useCreateCourse() {
  const invalidate = useInvalidateJourney()
  return useMutation({
    mutationFn: (input: CourseCreateInput) =>
      apiFetch<CourseResponse>("/courses", { method: "POST", body: input }),
    onSuccess: invalidate,
  })
}

export function useUpdateCourse() {
  const invalidate = useInvalidateJourney()
  return useMutation({
    mutationFn: ({ id, ...input }: CourseUpdateInput & { id: string }) =>
      apiFetch<CourseResponse>(`/courses/${id}`, { method: "PATCH", body: input }),
    onSuccess: invalidate,
  })
}

export function useDeleteCourse() {
  const invalidate = useInvalidateJourney()
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/courses/${id}`, { method: "DELETE" }),
    onSuccess: invalidate,
  })
}

// Inbox. Unread count polls every 30s and on window focus (IA-3); live push is phase 2.
export function useUnreadNotificationCount() {
  return useQuery({
    queryKey: ["notifications", "unread-count"],
    queryFn: () => apiFetch<NotificationUnreadCountResponse>("/notifications/unread-count"),
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  })
}

export function useNotifications(filter: { unread?: boolean; category?: NotificationCategory; limit?: number } = {}) {
  return useInfiniteQuery({
    queryKey: ["notifications", "list", filter],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams()
      if (pageParam) params.set("cursor", pageParam)
      if (filter.unread) params.set("unread", "true")
      if (filter.category) params.set("category", filter.category)
      if (filter.limit) params.set("limit", String(filter.limit))
      const qs = params.toString()
      return apiFetch<NotificationListResponse>(`/notifications${qs ? `?${qs}` : ""}`)
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    refetchOnWindowFocus: true,
  })
}

export function useSetNotificationRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, read }: { id: string; read: boolean }) =>
      apiFetch<NotificationItemResponse>(`/notifications/${id}/${read ? "read" : "unread"}`, { method: "PATCH" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["notifications"] }),
  })
}

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => apiFetch<NotificationReadAllResponse>("/notifications/read-all", { method: "POST" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["notifications"] }),
  })
}

// Public (no login): the signed token in the email link is the credential.
export function useUnsubscribePreview(token: string) {
  return useQuery({
    queryKey: ["notifications", "unsubscribe", token],
    queryFn: () => apiFetch<NotificationUnsubscribePreviewResponse>(`/notifications/unsubscribe?token=${encodeURIComponent(token)}`),
    enabled: token.length > 0,
    retry: false,
  })
}

export function useUnsubscribe() {
  return useMutation({
    mutationFn: (token: string) =>
      apiFetch<void>(`/notifications/unsubscribe?token=${encodeURIComponent(token)}`, { method: "POST" }),
  })
}

export function useNotificationPreferences() {
  return useQuery({
    queryKey: ["notifications", "preferences"],
    queryFn: () => apiFetch<NotificationPreferencesResponse>("/notification-preferences"),
  })
}

export function useUpdateNotificationPreference() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: NotificationPreferenceUpdateInput) =>
      apiFetch<NotificationPreferencesResponse>("/notification-preferences", { method: "PUT", body: input }),
    onSuccess: (grid) => qc.setQueryData(["notifications", "preferences"], grid),
  })
}

// ── Platform AI (platform admins only) ─────────────────────────────────────

const PLATFORM_AI = "platform-ai"
const aiBase = "/platform/ai"

function useInvalidatePlatformAi() {
  const qc = useQueryClient()
  return () => void qc.invalidateQueries({ queryKey: [PLATFORM_AI] })
}

export function useAiProviders() {
  return useQuery({ queryKey: [PLATFORM_AI, "providers"], queryFn: () => apiFetch<AiProviderResponse[]>(`${aiBase}/providers`) })
}

export function useCreateAiProvider() {
  const invalidate = useInvalidatePlatformAi()
  return useMutation({
    mutationFn: (input: AiProviderCreateInput) => apiFetch<AiProviderResponse>(`${aiBase}/providers`, { method: "POST", body: input }),
    onSuccess: invalidate,
  })
}

export function useUpdateAiProvider() {
  const invalidate = useInvalidatePlatformAi()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: AiProviderUpdateInput }) =>
      apiFetch<AiProviderResponse>(`${aiBase}/providers/${id}`, { method: "PATCH", body: input }),
    onSuccess: invalidate,
  })
}

export function useDeleteAiProvider() {
  const invalidate = useInvalidatePlatformAi()
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`${aiBase}/providers/${id}`, { method: "DELETE" }),
    onSuccess: invalidate,
  })
}

export function useTestAiProvider() {
  return useMutation({
    mutationFn: (id: string) => apiFetch<AiProviderTestResponse>(`${aiBase}/providers/${id}/test`, { method: "POST" }),
  })
}

export function useAiCatalog(providerId: string | null) {
  return useQuery({
    queryKey: [PLATFORM_AI, "catalog", providerId],
    queryFn: () => apiFetch<AiCatalogResponse>(`${aiBase}/providers/${providerId}/catalog`),
    enabled: Boolean(providerId),
    retry: false,
    staleTime: 5 * 60 * 1000,
  })
}

export function useAiModels() {
  return useQuery({ queryKey: [PLATFORM_AI, "models"], queryFn: () => apiFetch<AiModelResponse[]>(`${aiBase}/models`) })
}

export function useCreateAiModel() {
  const invalidate = useInvalidatePlatformAi()
  return useMutation({
    mutationFn: (input: AiModelCreateInput) => apiFetch<AiModelResponse>(`${aiBase}/models`, { method: "POST", body: input }),
    onSuccess: invalidate,
  })
}

export function useUpdateAiModel() {
  const invalidate = useInvalidatePlatformAi()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: AiModelUpdateInput }) =>
      apiFetch<AiModelResponse>(`${aiBase}/models/${id}`, { method: "PATCH", body: input }),
    onSuccess: invalidate,
  })
}

export function useDeleteAiModel() {
  const invalidate = useInvalidatePlatformAi()
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`${aiBase}/models/${id}`, { method: "DELETE" }),
    onSuccess: invalidate,
  })
}

export function useAiFallback() {
  return useQuery({ queryKey: [PLATFORM_AI, "fallback"], queryFn: () => apiFetch<AiFallbackResponse>(`${aiBase}/fallback`) })
}

export function useSetAiFallback() {
  const invalidate = useInvalidatePlatformAi()
  return useMutation({
    mutationFn: (modelIds: string[]) => apiFetch<AiFallbackResponse>(`${aiBase}/fallback`, { method: "PUT", body: { modelIds } }),
    onSuccess: invalidate,
  })
}

export function useAiUsage(query: { from: string; to: string; groupBy: "org" | "model" }) {
  const params = new URLSearchParams(query)
  return useQuery({ queryKey: [PLATFORM_AI, "usage", query], queryFn: () => apiFetch<AiUsageResponse>(`${aiBase}/usage?${params}`) })
}

export function useAiOrgUsage(orgId: string | null, range: { from: string; to: string }) {
  const params = new URLSearchParams(range)
  return useQuery({
    queryKey: [PLATFORM_AI, "usage", "org", orgId, range],
    queryFn: () => apiFetch<AiOrgUsageResponse>(`${aiBase}/usage/orgs/${orgId}?${params}`),
    enabled: Boolean(orgId),
  })
}
