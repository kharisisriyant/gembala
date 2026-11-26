import { useTranslation } from "react-i18next"
import type { EventResponse } from "@gembala/shared"

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
// Weeks start on Monday.
export const startOfWeek = (d: Date) => addDays(startOfDay(d), -((d.getDay() + 6) % 7))
export const sameDay = (a: Date, b: Date) => a.getTime() === b.getTime()

// An event belongs to a day when its [start, end) range overlaps the day.
export function eventsOn(events: EventResponse[], day: Date) {
  const from = day.getTime()
  const to = addDays(day, 1).getTime()
  return events
    .filter((e) => new Date(e.startAt).getTime() < to && new Date(e.endAt).getTime() > from)
    .sort((a, b) => a.startAt.localeCompare(b.startAt))
}

export function useCalendarFormat() {
  const { i18n } = useTranslation()
  const lang = i18n.language
  return {
    date: (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString(lang, o),
    time: (iso: string) =>
      new Date(iso).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }),
  }
}
