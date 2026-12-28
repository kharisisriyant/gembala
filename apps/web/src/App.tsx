import { lazy, Suspense } from "react"
import { Routes, Route } from "react-router-dom"
import { Toaster } from "@/components/ui/sonner"
import { SheepParade } from "@/components/sheep-parade"
import { AuthProvider, RequireAuth, RequirePermission, RequirePlatformAdmin, RequireSystemAdmin } from "@/lib/auth"
import { PageLoading } from "@/components/page-loading"

// Each page is its own chunk, so a visitor downloads only the pages they open.
const Layout = lazy(async () => ({ default: (await import("@/components/layout")).Layout }))
const DashboardPage = lazy(async () => ({ default: (await import("@/pages/dashboard")).DashboardPage }))
const LandingPage = lazy(async () => ({ default: (await import("@/pages/landing")).LandingPage }))
const SmallGroupsPage = lazy(async () => ({ default: (await import("@/pages/small-groups")).SmallGroupsPage }))
const GroupDetailPage = lazy(async () => ({ default: (await import("@/pages/group-detail")).GroupDetailPage }))
const MembersPage = lazy(async () => ({ default: (await import("@/pages/members")).MembersPage }))
const TagsPage = lazy(async () => ({ default: (await import("@/pages/tags")).TagsPage }))
const RoomsPage = lazy(async () => ({ default: (await import("@/pages/rooms")).RoomsPage }))
const AssetsPage = lazy(async () => ({ default: (await import("@/pages/assets")).AssetsPage }))
const BookingsPage = lazy(async () => ({ default: (await import("@/pages/bookings")).BookingsPage }))
const EventsPage = lazy(async () => ({ default: (await import("@/pages/events")).EventsPage }))
const CalendarPage = lazy(async () => ({ default: (await import("@/pages/calendar")).CalendarPage }))
const SchedulingPage = lazy(async () => ({ default: (await import("@/pages/scheduling")).SchedulingPage }))
const SchedulingSettingsPage = lazy(async () => ({ default: (await import("@/pages/scheduling-settings")).SchedulingSettingsPage }))
const InvitesPage = lazy(async () => ({ default: (await import("@/pages/invites")).InvitesPage }))
const RolesPage = lazy(async () => ({ default: (await import("@/pages/roles")).RolesPage }))
const TeamPage = lazy(async () => ({ default: (await import("@/pages/team")).TeamPage }))
const ProfilePage = lazy(async () => ({ default: (await import("@/pages/profile")).ProfilePage }))
const TelegramPage = lazy(async () => ({ default: (await import("@/pages/telegram")).TelegramPage }))
const GoogleCalendarPage = lazy(async () => ({ default: (await import("@/pages/google-calendar")).GoogleCalendarPage }))
const PlatformAiPage = lazy(async () => ({ default: (await import("@/pages/platform-ai")).PlatformAiPage }))
const CareRequestsPage = lazy(async () => ({ default: (await import("@/pages/care-requests")).CareRequestsPage }))
const UnsubscribePage = lazy(async () => ({ default: (await import("@/pages/unsubscribe")).UnsubscribePage }))
const RosterRespondPage = lazy(async () => ({ default: (await import("@/pages/roster-respond")).RosterRespondPage }))
const NotificationsPage = lazy(async () => ({ default: (await import("@/pages/notifications")).NotificationsPage }))
const JourneyPage = lazy(async () => ({ default: (await import("@/pages/journey")).JourneyPage }))
const LoginPage = lazy(async () => ({ default: (await import("@/pages/auth/login")).LoginPage }))
const RegisterPage = lazy(async () => ({ default: (await import("@/pages/auth/register")).RegisterPage }))
const ForgotPasswordPage = lazy(async () => ({ default: (await import("@/pages/auth/forgot-password")).ForgotPasswordPage }))
const ResetPasswordPage = lazy(async () => ({ default: (await import("@/pages/auth/reset-password")).ResetPasswordPage }))
const AcceptInvitePage = lazy(async () => ({ default: (await import("@/pages/auth/accept-invite")).AcceptInvitePage }))
const LegalPage = lazy(async () => ({ default: (await import("@/pages/legal")).LegalPage }))
const NotFoundPage = lazy(async () => ({ default: (await import("@/pages/not-found")).NotFoundPage }))

export default function App() {
  return (
    <AuthProvider>
      <Suspense fallback={<PageLoading className="h-dvh" />}>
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
      </Suspense>
      <Toaster richColors position="top-right" />
      <SheepParade />
    </AuthProvider>
  )
}
