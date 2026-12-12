import { useEffect, useRef } from "react"
import { resourceNames } from "@/lib/event-resources"
import type { EventResponse } from "@gembala/shared"
import { cn } from "@/lib/utils"
import { addDays, eventsOn, sameDay, useCalendarFormat } from "@/lib/calendar"
import { EventLink } from "./event-link"

const HOUR_PX = 48
const MIN_BLOCK_PX = 22
const FIRST_VISIBLE_HOUR = 7
const HOURS = Array.from({ length: 24 }, (_, h) => h)

type Placed = { event: EventResponse; top: number; height: number; lane: number; lanes: number }

// Clamp each event to the day, then split overlapping events into side-by-side lanes.
function place(events: EventResponse[], day: Date): Placed[] {
  const dayStart = day.getTime()
  const dayEnd = addDays(day, 1).getTime()
  const items = eventsOn(events, day).map((event) => {
    const start = Math.max(new Date(event.startAt).getTime(), dayStart)
    const end = Math.min(new Date(event.endAt).getTime(), dayEnd)
    const top = ((start - dayStart) / 3_600_000) * HOUR_PX
    const height = Math.max(((end - start) / 3_600_000) * HOUR_PX, MIN_BLOCK_PX)
    return { event, start, end: Math.max(end, start + (MIN_BLOCK_PX / HOUR_PX) * 3_600_000), top, height }
  })

  const placed: Placed[] = []
  let cluster: Placed[] = []
  let laneEnds: number[] = []
  let clusterEnd = 0
  const flush = () => {
    cluster.forEach((p) => (p.lanes = laneEnds.length))
    placed.push(...cluster)
    cluster = []
    laneEnds = []
  }
  for (const it of items) {
    if (cluster.length && it.start >= clusterEnd) flush()
    let lane = laneEnds.findIndex((end) => end <= it.start)
    if (lane === -1) lane = laneEnds.length
    laneEnds[lane] = it.end
    clusterEnd = cluster.length ? Math.max(clusterEnd, it.end) : it.end
    cluster.push({ event: it.event, top: it.top, height: it.height, lane, lanes: 1 })
  }
  flush()
  return placed
}

export function TimeGrid({ days, today, events }: { days: Date[]; today: Date; events: EventResponse[] }) {
  const fmt = useCalendarFormat()
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = FIRST_VISIBLE_HOUR * HOUR_PX
  }, [])

  const cols = { gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0, 1fr))` }
  const minWidth = days.length > 1 ? "min-w-[44rem]" : ""

  return (
    <div ref={scroller} className="max-h-[70vh] overflow-auto">
      <div className={minWidth}>
        <div className="bg-card sticky top-0 z-20 grid border-b" style={cols}>
          <div />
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
        <div className="grid" style={cols}>
          <div>
            {HOURS.map((h) => (
              <div key={h} className="text-muted-foreground relative pr-2 text-right text-xs" style={{ height: HOUR_PX }}>
                {h > 0 && <span className="absolute -top-2 right-2">{String(h).padStart(2, "0")}:00</span>}
              </div>
            ))}
          </div>
          {days.map((d) => (
            <div key={d.getTime()} className="relative border-l" style={{ height: HOUR_PX * 24 }}>
              {HOURS.map((h) => (
                <div key={h} className="border-b" style={{ height: HOUR_PX }} />
              ))}
              {place(events, d).map((p) => (
                <EventLink
                  key={p.event.id}
                  event={p.event}
                  className="bg-info-soft text-info absolute overflow-hidden rounded border-l-2 border-current px-1.5 py-0.5 text-left text-xs leading-tight"
                  style={{
                    top: p.top,
                    height: p.height,
                    left: `${(p.lane / p.lanes) * 100}%`,
                    width: `calc(${100 / p.lanes}% - 2px)`,
                  }}
                >
                  <div className="truncate font-medium">{p.event.title}</div>
                  <div className="truncate opacity-80">
                    {fmt.time(p.event.startAt)}–{fmt.time(p.event.endAt)}
                    {p.event.resources.length > 0 && ` · ${resourceNames(p.event)}`}
                  </div>
                </EventLink>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
