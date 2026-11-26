import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { ChevronLeft, ChevronRight } from "lucide-react"
import type { EventResponse, RoomResponse } from "@gembala/shared"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { PageHeader } from "@/components/page-header"
import { EditEventDialog } from "@/components/edit-event-dialog"
import { useAuth } from "@/lib/auth"
import { useEvents, useRooms } from "@/lib/queries"
import { cn } from "@/lib/utils"

type View = "events" | "rooms"

const MAX_CHIPS = 3

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
// Weeks start on Monday.
const startOfWeek = (d: Date) => addDays(startOfDay(d), -((d.getDay() + 6) % 7))
const sameDay = (a: Date, b: Date) => a.getTime() === b.getTime()

// An event belongs to a day when its [start, end) range overlaps the day.
function eventsOn(events: EventResponse[], day: Date) {
  const from = day.getTime()
  const to = addDays(day, 1).getTime()
  return events
    .filter((e) => new Date(e.startAt).getTime() < to && new Date(e.endAt).getTime() > from)
    .sort((a, b) => a.startAt.localeCompare(b.startAt))
}

export function CalendarPage() {
  const { t, i18n } = useTranslation("calendar")
  const { hasPermission } = useAuth()
  const canViewRooms = hasPermission("rooms", "read")
  const canEdit = hasPermission("events", "update")
  const { data: events = [] } = useEvents()
  const { data: rooms = [] } = useRooms()
  const [view, setView] = useState<View>("events")
  const [cursor, setCursor] = useState(() => startOfDay(new Date()))
  const lang = i18n.language

  const isMonth = view === "events"
  const today = startOfDay(new Date())

  const days = useMemo(() => {
    if (isMonth) {
      const first = startOfWeek(new Date(cursor.getFullYear(), cursor.getMonth(), 1))
      const last = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0)
      const weeks = Math.ceil((last.getTime() - first.getTime()) / (7 * 86_400_000))
      return Array.from({ length: weeks * 7 }, (_, i) => addDays(first, i))
    }
    const first = startOfWeek(cursor)
    return Array.from({ length: 7 }, (_, i) => addDays(first, i))
  }, [cursor, isMonth])

  const step = (dir: -1 | 1) =>
    setCursor((c) => (isMonth ? new Date(c.getFullYear(), c.getMonth() + dir, 1) : addDays(c, dir * 7)))

  const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString(lang, o)
  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" })

  const title = isMonth
    ? fmt(cursor, { month: "long", year: "numeric" })
    : `${fmt(days[0], { day: "numeric", month: "short" })} – ${fmt(days[6], { day: "numeric", month: "short", year: "numeric" })}`

  const chip = (e: EventResponse, label: string) => {
    const cls = "bg-info-soft text-info block w-full truncate rounded px-1.5 py-0.5 text-left text-xs"
    return canEdit ? (
      <EditEventDialog
        key={e.id}
        event={e}
        trigger={
          <button type="button" className={cn(cls, "hover:bg-info-soft/70")}>
            {label}
          </button>
        }
      />
    ) : (
      <span key={e.id} className={cls}>
        {label}
      </span>
    )
  }

  return (
    <div>
      <PageHeader title={t("page.title")} subtitle={t("page.subtitle")} />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" aria-label={t("nav.prev")} onClick={() => step(-1)}>
            <ChevronLeft className="size-4" />
          </Button>
          <Button variant="outline" size="icon" aria-label={t("nav.next")} onClick={() => step(1)}>
            <ChevronRight className="size-4" />
          </Button>
          <Button variant="outline" onClick={() => setCursor(today)}>
            {t("nav.today")}
          </Button>
          <h2 className="ml-2 text-lg font-medium capitalize">{title}</h2>
        </div>
        {canViewRooms && (
          <Tabs value={view} onValueChange={(v) => setView(v as View)}>
            <TabsList>
              <TabsTrigger value="events">{t("views.events")}</TabsTrigger>
              <TabsTrigger value="rooms">{t("views.rooms")}</TabsTrigger>
            </TabsList>
          </Tabs>
        )}
      </div>

      <Card className="py-0">
        <CardContent className="overflow-x-auto p-0">
          {isMonth ? (
            <MonthGrid
              days={days}
              month={cursor.getMonth()}
              today={today}
              events={events}
              weekday={(d) => fmt(d, { weekday: "short" })}
              chip={chip}
              time={time}
              moreLabel={(n) => t("more", { count: n })}
            />
          ) : (
            <RoomGrid
              days={days}
              today={today}
              rooms={rooms.filter((r) => r.isActive)}
              events={events}
              weekday={(d) => fmt(d, { weekday: "short", day: "numeric" })}
              chip={chip}
              time={time}
              roomHeader={t("rooms.room")}
              emptyLabel={t("rooms.empty")}
            />
          )}
        </CardContent>
      </Card>
    </div>
  )
}

type GridProps = {
  days: Date[]
  today: Date
  events: EventResponse[]
  weekday: (d: Date) => string
  chip: (e: EventResponse, label: string) => React.ReactNode
  time: (iso: string) => string
}

function MonthGrid({
  days,
  month,
  today,
  events,
  weekday,
  chip,
  time,
  moreLabel,
}: GridProps & { month: number; moreLabel: (n: number) => string }) {
  return (
    <div className="min-w-[44rem]">
      <div className="grid grid-cols-7 border-b">
        {days.slice(0, 7).map((d) => (
          <div key={d.getTime()} className="text-muted-foreground px-2 py-2 text-xs font-medium uppercase">
            {weekday(d)}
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
              {list.slice(0, MAX_CHIPS).map((e) => chip(e, `${time(e.startAt)} ${e.title}`))}
              {list.length > MAX_CHIPS && (
                <div className="text-muted-foreground px-1.5 text-xs">{moreLabel(list.length - MAX_CHIPS)}</div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function RoomGrid({
  days,
  today,
  rooms,
  events,
  weekday,
  chip,
  time,
  roomHeader,
  emptyLabel,
}: GridProps & { rooms: RoomResponse[]; roomHeader: string; emptyLabel: string }) {
  if (rooms.length === 0) {
    return <div className="text-muted-foreground py-12 text-center">{emptyLabel}</div>
  }
  const cols = "grid-cols-[9rem_repeat(7,minmax(7rem,1fr))]"
  return (
    <div className="min-w-[60rem]">
      <div className={cn("grid border-b", cols)}>
        <div className="text-muted-foreground px-2 py-2 text-xs font-medium uppercase">{roomHeader}</div>
        {days.map((d) => (
          <div
            key={d.getTime()}
            className={cn(
              "px-2 py-2 text-xs font-medium uppercase",
              sameDay(d, today) ? "text-primary" : "text-muted-foreground",
            )}
          >
            {weekday(d)}
          </div>
        ))}
      </div>
      {rooms.map((r) => (
        <div key={r.id} className={cn("grid border-b last:border-b-0", cols)}>
          <div className="border-r px-2 py-2 text-sm font-medium">{r.name}</div>
          {days.map((d) => (
            <div key={d.getTime()} className="min-h-16 space-y-1 border-r p-1.5 last:border-r-0">
              {eventsOn(events, d)
                .filter((e) => e.room?.id === r.id)
                .map((e) => chip(e, `${time(e.startAt)}–${time(e.endAt)} ${e.title}`))}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
