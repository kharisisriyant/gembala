import { useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { Calendar, CalendarDays, CalendarRange, ChevronLeft, ChevronRight, DoorOpen, List } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { LoadError } from "@/components/load-error"
import { PageHeader } from "@/components/page-header"
import { Agenda } from "@/components/calendar/agenda"
import { MonthGrid } from "@/components/calendar/month-grid"
import { ResourceGrid, type UsageRow } from "@/components/calendar/resource-grid"
import { TimeGrid } from "@/components/calendar/time-grid"
import { useAuth } from "@/lib/auth"
import { addDays, startOfDay, startOfWeek, useCalendarFormat } from "@/lib/calendar"
import { useAssets, useBookings, useEvents, useRooms } from "@/lib/queries"

type View = "month" | "week" | "day" | "agenda" | "resources"
type UsageFilter = "all" | "room" | "asset"

const VIEW_ICONS = {
  month: CalendarDays,
  week: CalendarRange,
  day: Calendar,
  agenda: List,
  resources: DoorOpen,
} satisfies Record<View, React.ComponentType<{ className?: string }>>

const monthDays = (cursor: Date, padToWeeks: boolean) => {
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
  const last = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0)
  const from = padToWeeks ? startOfWeek(first) : first
  const to = padToWeeks ? addDays(startOfWeek(last), 6) : last
  const count = Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1
  return Array.from({ length: count }, (_, i) => addDays(from, i))
}

const pad = (n: number) => String(n).padStart(2, "0")

export function CalendarPage() {
  const { t } = useTranslation("calendar")
  const { hasPermission } = useAuth()
  const fmt = useCalendarFormat()
  const { data: events = [], isLoadingError, refetch } = useEvents()
  const { data: rooms = [] } = useRooms()
  const { data: assets = [] } = useAssets()
  const { data: bookings = [] } = useBookings()
  const [usageFilter, setUsageFilter] = useState<UsageFilter>("all")
  const [view, setView] = useState<View>("month")
  const [cursor, setCursor] = useState(() => startOfDay(new Date()))
  const today = startOfDay(new Date())
  const picker = useRef<HTMLInputElement>(null)

  const byMonth = view === "month" || view === "agenda"
  const days = useMemo(() => {
    if (byMonth) return monthDays(cursor, view === "month")
    if (view === "day") return [cursor]
    const first = startOfWeek(cursor)
    return Array.from({ length: 7 }, (_, i) => addDays(first, i))
  }, [cursor, view, byMonth])

  const step = (dir: -1 | 1) =>
    setCursor((c) => {
      if (byMonth) return new Date(c.getFullYear(), c.getMonth() + dir, 1)
      return addDays(c, dir * (view === "day" ? 1 : 7))
    })

  const title = byMonth
    ? fmt.date(cursor, { month: "long", year: "numeric" })
    : view === "day"
      ? fmt.date(cursor, { weekday: "long", day: "numeric", month: "long", year: "numeric" })
      : `${fmt.date(days[0], { day: "numeric", month: "short" })} – ${fmt.date(days[6], { day: "numeric", month: "short", year: "numeric" })}`

  // Month-level views pick a month; the others pick any date (week views show the week containing it).
  const pickerValue = `${cursor.getFullYear()}-${pad(cursor.getMonth() + 1)}${byMonth ? "" : `-${pad(cursor.getDate())}`}`
  const onPick = (value: string) => {
    const [y, m, d] = value.split("-").map(Number)
    if (y && m) setCursor(new Date(y, m - 1, d || 1))
  }

  const usageRows: UsageRow[] = [
    ...rooms.filter((r) => r.isActive).map((r) => ({ type: "room" as const, id: r.id, name: r.name })),
    ...assets.filter((a) => a.isActive).map((a) => ({ type: "asset" as const, id: a.id, name: a.name })),
  ].filter((r) => usageFilter === "all" || r.type === usageFilter)

  const viewKeys: View[] = ["month", "week", "day", "agenda", ...(hasPermission("bookings", "read") ? (["resources"] as const) : [])]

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
          <div className="relative ml-2">
            <Button
              variant="ghost"
              className="text-lg font-medium capitalize"
              aria-label={t("nav.pick")}
              onClick={() => picker.current?.showPicker()}
            >
              {title}
              <CalendarDays className="size-4" />
            </Button>
            <input
              ref={picker}
              type={byMonth ? "month" : "date"}
              value={pickerValue}
              onChange={(e) => onPick(e.target.value)}
              tabIndex={-1}
              aria-hidden
              className="pointer-events-none absolute bottom-0 left-0 h-0 w-0 opacity-0"
            />
          </div>
        </div>
        <Tabs value={view} onValueChange={(v) => setView(v as View)}>
          <TabsList>
            {viewKeys.map((v) => {
              const Icon = VIEW_ICONS[v]
              return (
                <Tooltip key={v}>
                  <TooltipTrigger asChild>
                    <TabsTrigger value={v} aria-label={t(`views.${v}`)}>
                      <Icon />
                    </TabsTrigger>
                  </TooltipTrigger>
                  <TooltipContent>{t(`views.${v}`)}</TooltipContent>
                </Tooltip>
              )
            })}
          </TabsList>
        </Tabs>
      </div>

      {isLoadingError && <LoadError onRetry={refetch} />}

      {view === "resources" && (
        <Tabs value={usageFilter} onValueChange={(v) => setUsageFilter(v as UsageFilter)} className="mb-4">
          <TabsList>
            <TabsTrigger value="all">{t("resources.all")}</TabsTrigger>
            <TabsTrigger value="room">{t("resources.rooms")}</TabsTrigger>
            <TabsTrigger value="asset">{t("resources.assets")}</TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      <Card className="py-0">
        <CardContent className="overflow-x-auto p-0">
          {view === "month" && <MonthGrid days={days} month={cursor.getMonth()} today={today} events={events} />}
          {(view === "week" || view === "day") && <TimeGrid days={days} today={today} events={events} />}
          {view === "agenda" && <Agenda days={days} events={events} />}
          {view === "resources" && (
            <ResourceGrid days={days} today={today} rows={usageRows} bookings={bookings} events={events} />
          )}
        </CardContent>
      </Card>
    </div>
  )
}
