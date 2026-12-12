import type { EventResponse } from "@gembala/shared"
import { resourceNames } from "@/lib/event-resources"
import { useTranslation } from "react-i18next"
import { Globe, MapPin } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { eventsOn, useCalendarFormat } from "@/lib/calendar"
import { EventLink } from "./event-link"

export function Agenda({ days, events }: { days: Date[]; events: EventResponse[] }) {
  const { t } = useTranslation("calendar")
  const fmt = useCalendarFormat()
  const groups = days.map((d) => ({ day: d, list: eventsOn(events, d) })).filter((g) => g.list.length > 0)

  if (groups.length === 0) {
    return <div className="text-muted-foreground py-12 text-center">{t("agenda.empty")}</div>
  }
  return (
    <div className="divide-y">
      {groups.map(({ day, list }) => (
        <section key={day.getTime()} className="grid gap-2 p-3 sm:grid-cols-[9rem_1fr] sm:gap-4">
          <h3 className="text-sm font-medium capitalize">
            {fmt.date(day, { weekday: "long", day: "numeric", month: "short" })}
          </h3>
          <div className="space-y-1.5">
            {list.map((e) => (
              <EventLink
                key={e.id}
                event={e}
                className="hover:bg-muted/60 flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-2 py-1.5 text-left text-sm"
              >
                <span className="text-muted-foreground w-28 shrink-0 tabular-nums">
                  {fmt.time(e.startAt)}–{fmt.time(e.endAt)}
                </span>
                <span className="font-medium">{e.title}</span>
                {e.resources.length > 0 && (
                  <span className="text-muted-foreground flex items-center gap-1">
                    <MapPin className="size-3.5" /> {resourceNames(e)}
                  </span>
                )}
                {e.isPublic && (
                  <Badge variant="info" className="gap-1">
                    <Globe className="size-3" /> {t("agenda.public")}
                  </Badge>
                )}
              </EventLink>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
