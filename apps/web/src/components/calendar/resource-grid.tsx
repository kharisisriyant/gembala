import type { BookingResponse, EventResponse } from "@gembala/shared"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import { eventsOn, sameDay, useCalendarFormat } from "@/lib/calendar"
import { EventLink } from "./event-link"

export type UsageRow = { type: "room" | "asset"; id: string; name: string }

// Rows are rooms and assets, columns are days; each cell lists the confirmed
// bookings that touch that day. Bookings that belong to an event open it.
export function ResourceGrid({
  days,
  today,
  rows,
  bookings,
  events,
}: {
  days: Date[]
  today: Date
  rows: UsageRow[]
  bookings: BookingResponse[]
  events: EventResponse[]
}) {
  const { t } = useTranslation("calendar")
  const fmt = useCalendarFormat()
  if (rows.length === 0) {
    return <div className="text-muted-foreground py-12 text-center">{t("resources.empty")}</div>
  }
  const eventById = new Map(events.map((e) => [e.id, e]))
  const confirmed = bookings.filter((b) => b.status === "confirmed")
  const cols = "grid-cols-[9rem_repeat(7,minmax(7rem,1fr))]"
  const chip = "bg-info-soft text-info block w-full truncate rounded px-1.5 py-0.5 text-left text-xs"
  return (
    <div className="min-w-[60rem]">
      <div className={cn("grid border-b", cols)}>
        <div className="text-muted-foreground px-2 py-2 text-xs font-medium uppercase">{t("resources.resource")}</div>
        {days.map((d) => (
          <div
            key={d.getTime()}
            className={cn(
              "px-2 py-2 text-xs font-medium uppercase",
              sameDay(d, today) ? "text-primary" : "text-muted-foreground",
            )}
          >
            {fmt.date(d, { weekday: "short", day: "numeric" })}
          </div>
        ))}
      </div>
      {rows.map((r) => {
        const own = confirmed.filter((b) => b.resource.type === r.type && b.resource.id === r.id)
        return (
          <div key={`${r.type}:${r.id}`} className={cn("grid border-b last:border-b-0", cols)}>
            <div className="border-r px-2 py-2 text-sm font-medium">{r.name}</div>
            {days.map((d) => (
              <div key={d.getTime()} className="min-h-16 space-y-1 border-r p-1.5 last:border-r-0">
                {eventsOn(own, d).map((b) => {
                  const label = `${fmt.time(b.startAt)}–${fmt.time(b.endAt)} ${b.title}`
                  const event = b.eventId ? eventById.get(b.eventId) : undefined
                  return event ? (
                    <EventLink key={b.id} event={event} className={chip}>
                      {label}
                    </EventLink>
                  ) : (
                    <div key={b.id} className={chip} title={b.borrowerName}>
                      {label}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}
