import type { EventResponse } from "@gembala/shared"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import { eventsOn, sameDay, useCalendarFormat } from "@/lib/calendar"
import { EventLink } from "./event-link"

const MAX_CHIPS = 3

export function MonthGrid({
  days,
  month,
  today,
  events,
}: {
  days: Date[]
  month: number
  today: Date
  events: EventResponse[]
}) {
  const { t } = useTranslation("calendar")
  const fmt = useCalendarFormat()
  return (
    <div className="min-w-[44rem]">
      <div className="grid grid-cols-7 border-b">
        {days.slice(0, 7).map((d) => (
          <div key={d.getTime()} className="text-muted-foreground px-2 py-2 text-xs font-medium uppercase">
            {fmt.date(d, { weekday: "short" })}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const list = eventsOn(events, d)
          return (
            <div
              key={d.getTime()}
              className={cn(
                "min-h-28 space-y-1 border-r border-b p-1.5 [&:nth-child(7n)]:border-r-0",
                d.getMonth() !== month && "bg-muted/40 text-muted-foreground",
              )}
            >
              <div
                className={cn(
                  "mb-1 flex size-6 items-center justify-center rounded-full text-xs",
                  sameDay(d, today) && "bg-primary text-primary-foreground",
                )}
              >
                {d.getDate()}
              </div>
              {list.slice(0, MAX_CHIPS).map((e) => (
                <EventLink
                  key={e.id}
                  event={e}
                  className="bg-info-soft text-info block w-full truncate rounded px-1.5 py-0.5 text-left text-xs"
                >
                  {fmt.time(e.startAt)} {e.title}
                </EventLink>
              ))}
              {list.length > MAX_CHIPS && (
                <div className="text-muted-foreground px-1.5 text-xs">
                  {t("more", { count: list.length - MAX_CHIPS })}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
