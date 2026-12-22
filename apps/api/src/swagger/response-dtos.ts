import { createZodDto } from "nestjs-zod"
import {
  rosterAssignmentPublicResponseSchema,
  rosterLinkResponseSchema,
  rosterNotifyResponseSchema,
  notificationItemResponseSchema,
  notificationListResponseSchema,
  notificationPreferencesResponseSchema,
  notificationReadAllResponseSchema,
  notificationUnsubscribePreviewResponseSchema,
  notificationUnreadCountResponseSchema,
  attendanceHeatmapResponseSchema,
  authResponseSchema,
  authConfigResponseSchema,
  healthResponseSchema,
  googleCalendarStatusResponseSchema,
  googleConnectUrlResponseSchema,
  aiProviderResponseSchema,
  aiProviderTestResponseSchema,
  aiCatalogResponseSchema,
  aiModelResponseSchema,
  aiFallbackResponseSchema,
  aiUsageResponseSchema,
  aiOrgUsageResponseSchema,
  csrfResponseSchema,
  organizationInviteResponseSchema,
  careRequestAssigneeResponseSchema,
  digestPreferencesResponseSchema,
  digestPreviewResponseSchema,
  careRequestResponseSchema,
  pastoralNoteResponseSchema,
  courseResponseSchema,
  enrollmentResponseSchema,
  leadershipAssessmentResponseSchema,
  memberJourneyResponseSchema,
  milestoneResponseSchema,
  pipelineRowResponseSchema,
  journeyStageResponseSchema,
  dashboardResponseSchema,
  eventResponseSchema,
  groupDetailResponseSchema,
  groupSummaryResponseSchema,
  householdCountResponseSchema,
  householdResponseSchema,
  instanceTypeResponseSchema,
  invitePreviewResponseSchema,
  inviteResponseSchema,
  meResponseSchema,
  memberDetailResponseSchema,
  memberImportResultSchema,
  memberRelationshipResponseSchema,
  memberResponseSchema,
  roleAssignmentResponseSchema,
  roleResponseSchema,
  roleTemplateResponseSchema,
  roomResponseSchema,
  assetResponseSchema,
  bookingResponseSchema,
  scheduleEventDetailResponseSchema,
  serviceInstanceResponseSchema,
  sessionResponseSchema,
  tagResponseSchema,
  teamMemberResponseSchema,
} from "@gembala/shared"

// Response-side DTOs, used only by @nestjs/swagger decorators to describe
// what controllers return. Request DTOs live next to their controllers.

export class AuthResponseDto extends createZodDto(authResponseSchema) {}
export class CsrfResponseDto extends createZodDto(csrfResponseSchema) {}
export class MeResponseDto extends createZodDto(meResponseSchema) {}
export class RoleResponseDto extends createZodDto(roleResponseSchema) {}
export class TeamMemberResponseDto extends createZodDto(teamMemberResponseSchema) {}
export class TagResponseDto extends createZodDto(tagResponseSchema) {}
export class MemberResponseDto extends createZodDto(memberResponseSchema) {}
export class MemberDetailResponseDto extends createZodDto(memberDetailResponseSchema) {}
export class MemberImportResultDto extends createZodDto(memberImportResultSchema) {}
export class MemberRelationshipResponseDto extends createZodDto(memberRelationshipResponseSchema) {}
export class HouseholdResponseDto extends createZodDto(householdResponseSchema) {}
export class HouseholdCountResponseDto extends createZodDto(householdCountResponseSchema) {}
export class GroupSummaryResponseDto extends createZodDto(groupSummaryResponseSchema) {}
export class GroupDetailResponseDto extends createZodDto(groupDetailResponseSchema) {}
export class SessionResponseDto extends createZodDto(sessionResponseSchema) {}
export class AttendanceHeatmapResponseDto extends createZodDto(attendanceHeatmapResponseSchema) {}
export class RoomResponseDto extends createZodDto(roomResponseSchema) {}
export class AssetResponseDto extends createZodDto(assetResponseSchema) {}
export class BookingResponseDto extends createZodDto(bookingResponseSchema) {}
export class EventResponseDto extends createZodDto(eventResponseSchema) {}
export class InstanceTypeResponseDto extends createZodDto(instanceTypeResponseSchema) {}
export class RoleTemplateResponseDto extends createZodDto(roleTemplateResponseSchema) {}
export class ServiceInstanceResponseDto extends createZodDto(serviceInstanceResponseSchema) {}
export class RoleAssignmentResponseDto extends createZodDto(roleAssignmentResponseSchema) {}
export class RosterLinkResponseDto extends createZodDto(rosterLinkResponseSchema) {}
export class RosterNotifyResponseDto extends createZodDto(rosterNotifyResponseSchema) {}
export class RosterAssignmentPublicResponseDto extends createZodDto(rosterAssignmentPublicResponseSchema) {}
export class ScheduleEventDetailResponseDto extends createZodDto(scheduleEventDetailResponseSchema) {}
export class InviteResponseDto extends createZodDto(inviteResponseSchema) {}
export class InvitePreviewResponseDto extends createZodDto(invitePreviewResponseSchema) {}
export class DashboardResponseDto extends createZodDto(dashboardResponseSchema) {}
export class CareRequestResponseDto extends createZodDto(careRequestResponseSchema) {}
export class CareRequestAssigneeResponseDto extends createZodDto(careRequestAssigneeResponseSchema) {}
export class PastoralNoteResponseDto extends createZodDto(pastoralNoteResponseSchema) {}
export class CourseResponseDto extends createZodDto(courseResponseSchema) {}
export class MilestoneResponseDto extends createZodDto(milestoneResponseSchema) {}
export class EnrollmentResponseDto extends createZodDto(enrollmentResponseSchema) {}
export class LeadershipAssessmentResponseDto extends createZodDto(leadershipAssessmentResponseSchema) {}
export class MemberJourneyResponseDto extends createZodDto(memberJourneyResponseSchema) {}
export class PipelineRowResponseDto extends createZodDto(pipelineRowResponseSchema) {}
export class JourneyStageResponseDto extends createZodDto(journeyStageResponseSchema) {}

export class OrganizationInviteResponseDto extends createZodDto(organizationInviteResponseSchema) {}
export class DigestPreferencesResponseDto extends createZodDto(digestPreferencesResponseSchema) {}
export class DigestPreviewResponseDto extends createZodDto(digestPreviewResponseSchema) {}

export class NotificationItemResponseDto extends createZodDto(notificationItemResponseSchema) {}
export class NotificationListResponseDto extends createZodDto(notificationListResponseSchema) {}
export class NotificationUnreadCountResponseDto extends createZodDto(notificationUnreadCountResponseSchema) {}
export class NotificationReadAllResponseDto extends createZodDto(notificationReadAllResponseSchema) {}
export class NotificationUnsubscribePreviewResponseDto extends createZodDto(notificationUnsubscribePreviewResponseSchema) {}
export class NotificationPreferencesResponseDto extends createZodDto(notificationPreferencesResponseSchema) {}

export class AuthConfigResponseDto extends createZodDto(authConfigResponseSchema) {}
export class GoogleCalendarStatusResponseDto extends createZodDto(googleCalendarStatusResponseSchema) {}
export class GoogleConnectUrlResponseDto extends createZodDto(googleConnectUrlResponseSchema) {}
export class AiProviderResponseDto extends createZodDto(aiProviderResponseSchema) {}
export class AiProviderTestResponseDto extends createZodDto(aiProviderTestResponseSchema) {}
export class AiCatalogResponseDto extends createZodDto(aiCatalogResponseSchema) {}
export class AiModelResponseDto extends createZodDto(aiModelResponseSchema) {}
export class AiFallbackResponseDto extends createZodDto(aiFallbackResponseSchema) {}
export class AiUsageResponseDto extends createZodDto(aiUsageResponseSchema) {}
export class AiOrgUsageResponseDto extends createZodDto(aiOrgUsageResponseSchema) {}
export class HealthResponseDto extends createZodDto(healthResponseSchema) {}
