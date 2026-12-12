import { Routes, Route } from "react-router-dom"
import { Toaster } from "@/components/ui/sonner"
import { SheepParade } from "@/components/sheep-parade"
import { AuthProvider, RequireAuth, RequirePermission, RequirePlatformAdmin, RequireSystemAdmin } from "@/lib/auth"
import { Layout } from "@/components/layout"
import { DashboardPage } from "@/pages/dashboard"
import { LandingPage } from "@/pages/landing"
import { SmallGroupsPage } from "@/pages/small-groups"
import { GroupDetailPage } from "@/pages/group-detail"
import { MembersPage } from "@/pages/members"
import { TagsPage } from "@/pages/tags"
import { RoomsPage } from "@/pages/rooms"
import { AssetsPage } from "@/pages/assets"
import { BookingsPage } from "@/pages/bookings"
import { EventsPage } from "@/pages/events"
import { CalendarPage } from "@/pages/calendar"
import { SchedulingPage } from "@/pages/scheduling"
import { SchedulingSettingsPage } from "@/pages/scheduling-settings"
import { InvitesPage } from "@/pages/invites"
import { RolesPage } from "@/pages/roles"
import { TeamPage } from "@/pages/team"
import { ProfilePage } from "@/pages/profile"
import { TelegramPage } from "@/pages/telegram"
import { GoogleCalendarPage } from "@/pages/google-calendar"
import { PlatformAiPage } from "@/pages/platform-ai"
import { CareRequestsPage } from "@/pages/care-requests"
import { UnsubscribePage } from "@/pages/unsubscribe"
import { RosterRespondPage } from "@/pages/roster-respond"
import { NotificationsPage } from "@/pages/notifications"
import { JourneyPage } from "@/pages/journey"
import { LoginPage } from "@/pages/auth/login"
import { RegisterPage } from "@/pages/auth/register"
import { ForgotPasswordPage } from "@/pages/auth/forgot-password"
import { ResetPasswordPage } from "@/pages/auth/reset-password"
import { AcceptInvitePage } from "@/pages/auth/accept-invite"

import { LegalPage } from "@/pages/legal"
import { NotFoundPage } from "@/pages/not-found"

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/privacy-policy" element={<LegalPage document="privacy" />} />
        <Route path="/terms-and-conditions" element={<LegalPage document="terms" />} />
        <Route path="/unsubscribe" element={<UnsubscribePage />} />
        <Route path="/roster/respond" element={<RosterRespondPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/accept-invite" element={<AcceptInvitePage />} />
        <Route
          element={
            <RequireAuth>
              <Layout />
            </RequireAuth>
          }
        >
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route
            path="/groups"
            element={
              <RequirePermission resource="groups" action="read">
                <SmallGroupsPage />
              </RequirePermission>
            }
          />
          <Route
            path="/groups/:id"
            element={
              <RequirePermission resource="groups" action="read">
                <GroupDetailPage />
              </RequirePermission>
            }
          />
          <Route
            path="/members"
            element={
              <RequirePermission resource="members" action="read">
                <MembersPage />
              </RequirePermission>
            }
          />
          <Route
            path="/care-requests"
            element={
              <RequirePermission resource="care_requests" action="read">
                <CareRequestsPage />
              </RequirePermission>
            }
          />
          <Route
            path="/journey"
            element={
              <RequirePermission resource="journey" action="read">
                <JourneyPage />
              </RequirePermission>
            }
          />
          <Route
            path="/tags"
            element={
              <RequirePermission resource="tags" action="read">
                <TagsPage />
              </RequirePermission>
            }
          />
          <Route
            path="/calendar"
            element={
              <RequirePermission resource="events" action="read">
                <CalendarPage />
              </RequirePermission>
            }
          />
          <Route
            path="/events"
            element={
              <RequirePermission resource="events" action="read">
                <EventsPage />
              </RequirePermission>
            }
          />
          <Route
            path="/scheduling"
            element={
              <RequirePermission resource="scheduling" action="read">
                <SchedulingPage />
              </RequirePermission>
            }
          />
          <Route
            path="/scheduling/settings"
            element={
              <RequirePermission resource="scheduling" action="read">
                <SchedulingSettingsPage />
              </RequirePermission>
            }
          />
          <Route
            path="/rooms"
            element={
              <RequirePermission resource="rooms" action="read">
                <RoomsPage />
              </RequirePermission>
            }
          />
          <Route
            path="/assets"
            element={
              <RequirePermission resource="assets" action="read">
                <AssetsPage />
              </RequirePermission>
            }
          />
          <Route
            path="/bookings"
            element={
              <RequirePermission resource="bookings" action="read">
                <BookingsPage />
              </RequirePermission>
            }
          />
          <Route
            path="/settings/invites"
            element={
              <RequirePermission resource="invites" action="read">
                <InvitesPage />
              </RequirePermission>
            }
          />
          <Route
            path="/settings/team"
            element={
              <RequireSystemAdmin>
                <TeamPage />
              </RequireSystemAdmin>
            }
          />
          <Route
            path="/settings/roles"
            element={
              <RequireSystemAdmin>
                <RolesPage />
              </RequireSystemAdmin>
            }
          />
          <Route
            path="/settings/google-calendar"
            element={
              <RequireSystemAdmin>
                <GoogleCalendarPage />
              </RequireSystemAdmin>
            }
          />
          <Route
            path="/platform/ai"
            element={
              <RequirePlatformAdmin>
                <PlatformAiPage />
              </RequirePlatformAdmin>
            }
          />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/settings/telegram" element={<TelegramPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <Toaster richColors position="top-right" />
      <SheepParade />
    </AuthProvider>
  )
}
