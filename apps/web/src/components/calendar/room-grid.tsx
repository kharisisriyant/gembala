import type { EventResponse, RoomResponse } from "@gembala/shared"
import { eventUsesRoom } from "@/lib/event-resources"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import { eventsOn, sameDay, useCalendarFormat } from "@/lib/calendar"
import { EventLink } from "./event-link"

export function RoomGrid({
  days,
  today,
  rooms,
  events,
}: {
  days: Date[]
  today: Date
  rooms: RoomResponse[]
  events: EventResponse[]
}) {
  const { t } = useTranslation("calendar")
  const fmt = useCalendarFormat()
  if (rooms.length === 0) {
    return <div className="text-muted-foreground py-12 text-center">{t("rooms.empty")}</div>
  }
  const cols = "grid-cols-[9rem_repeat(7,minmax(7rem,1fr))]"
  return (
    <div className="min-w-[60rem]">
      <div className={cn("grid border-b", cols)}>
        <div className="text-muted-foreground px-2 py-2 text-xs font-medium uppercase">{t("rooms.room")}</div>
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
      {rooms.map((r) => (
        <div key={r.id} className={cn("grid border-b last:border-b-0", cols)}>
          <div className="border-r px-2 py-2 text-sm font-medium">{r.name}</div>
          {days.map((d) => (
            <div key={d.getTime()} className="min-h-16 space-y-1 border-r p-1.5 last:border-r-0">
              {eventsOn(events, d)
                .filter((e) => eventUsesRoom(e, r.id))
                .map((e) => (
                  <EventLink
                    key={e.id}
                    event={e}
                    className="bg-info-soft text-info block w-full truncate rounded px-1.5 py-0.5 text-left text-xs"
                  >
                    {fmt.time(e.startAt)}–{fmt.time(e.endAt)} {e.title}
                  </EventLink>
                ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
