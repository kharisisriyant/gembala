import i18n from "i18next"
import { initReactI18next } from "react-i18next"
import LanguageDetector from "i18next-browser-languagedetector"
import authEn from "./locales/en/auth.json"
import authId from "./locales/id/auth.json"
import commonEn from "./locales/en/common.json"
import commonId from "./locales/id/common.json"
import landingEn from "./locales/en/landing.json"
import landingId from "./locales/id/landing.json"
import dashboardEn from "./locales/en/dashboard.json"
import dashboardId from "./locales/id/dashboard.json"
import membersEn from "./locales/en/members.json"
import membersId from "./locales/id/members.json"
import eventsEn from "./locales/en/events.json"
import eventsId from "./locales/id/events.json"
import calendarEn from "./locales/en/calendar.json"
import calendarId from "./locales/id/calendar.json"
import schedulingEn from "./locales/en/scheduling.json"
import schedulingId from "./locales/id/scheduling.json"
import groupsEn from "./locales/en/groups.json"
import groupsId from "./locales/id/groups.json"
import roomsEn from "./locales/en/rooms.json"
import roomsId from "./locales/id/rooms.json"
import assetsEn from "./locales/en/assets.json"
import assetsId from "./locales/id/assets.json"
import bookingsEn from "./locales/en/bookings.json"
import bookingsId from "./locales/id/bookings.json"
import tagsEn from "./locales/en/tags.json"
import tagsId from "./locales/id/tags.json"
import teamEn from "./locales/en/team.json"
import teamId from "./locales/id/team.json"
import invitesEn from "./locales/en/invites.json"
import invitesId from "./locales/id/invites.json"
import rolesEn from "./locales/en/roles.json"
import rolesId from "./locales/id/roles.json"
import profileEn from "./locales/en/profile.json"
import profileId from "./locales/id/profile.json"
import careRequestsEn from "./locales/en/care-requests.json"
import careRequestsId from "./locales/id/care-requests.json"
import journeyEn from "./locales/en/journey.json"
import journeyId from "./locales/id/journey.json"

import notificationsEn from "./locales/en/notifications.json"
import notificationsId from "./locales/id/notifications.json"
import googleEn from "./locales/en/google.json"
import googleId from "./locales/id/google.json"
import platformAiEn from "./locales/en/platform-ai.json"
import platformAiId from "./locales/id/platform-ai.json"
import legalEn from "./locales/en/legal.json"
import legalId from "./locales/id/legal.json"
import rosterEn from "./locales/en/roster.json"
import rosterId from "./locales/id/roster.json"
import notFoundEn from "./locales/en/not-found.json"
import notFoundId from "./locales/id/not-found.json"
import errorsEn from "./locales/en/errors.json"
import errorsId from "./locales/id/errors.json"

export const defaultNS = "common"

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: {
        auth: authEn,
        common: commonEn,
        legal: legalEn,
        roster: rosterEn,
        "not-found": notFoundEn,
        errors: errorsEn,
        google: googleEn,
        platformAi: platformAiEn,
        landing: landingEn,
        dashboard: dashboardEn,
        members: membersEn,
        events: eventsEn,
        calendar: calendarEn,
        scheduling: schedulingEn,
        groups: groupsEn,
        rooms: roomsEn,
        assets: assetsEn,
        bookings: bookingsEn,
        tags: tagsEn,
        team: teamEn,
        invites: invitesEn,
        roles: rolesEn,
        profile: profileEn,
        "care-requests": careRequestsEn,
        journey: journeyEn,
        notifications: notificationsEn,
      },
      id: {
        auth: authId,
        common: commonId,
        legal: legalId,
        roster: rosterId,
        "not-found": notFoundId,
        errors: errorsId,
        landing: landingId,
        dashboard: dashboardId,
        members: membersId,
        events: eventsId,
        calendar: calendarId,
        scheduling: schedulingId,
        groups: groupsId,
        rooms: roomsId,
        assets: assetsId,
        bookings: bookingsId,
        tags: tagsId,
        team: teamId,
        invites: invitesId,
        roles: rolesId,
        profile: profileId,
        "care-requests": careRequestsId,
        journey: journeyId,
        notifications: notificationsId,
        google: googleId,
        platformAi: platformAiId,
      },
    },
    fallbackLng: "id",
    supportedLngs: ["en", "id"],
    load: "languageOnly",
    defaultNS,
    detection: {
      order: ["localStorage", "navigator"],
      lookupLocalStorage: "gembala-lang",
      caches: ["localStorage"],
    },
    interpolation: { escapeValue: false },
  })

export default i18n
