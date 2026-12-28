import { Fragment } from "react"
import { useTranslation } from "react-i18next"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useAttendanceHeatmap } from "@/lib/queries"
import { dateLocale } from "@/lib/helpers"

function cellClass(rate: number | null): string {
  if (rate === null) return "bg-muted/30"
  if (rate === 0) return "bg-destructive/15"
  if (rate < 40) return "bg-primary/15"
  if (rate < 70) return "bg-primary/35"
  if (rate < 90) return "bg-primary/60"
  return "bg-primary/90"
}

function weekLabel(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString(dateLocale(), { day: "numeric", month: "short" })
}

function monthLabel(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString(dateLocale(), { month: "short" })
}

export function AttendanceHeatmap() {
  const { t } = useTranslation("groups")
  const { data, isLoading } = useAttendanceHeatmap()

  if (isLoading || !data || data.groups.length === 0) return null

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>{t("attendanceHeatmap.title")}</CardTitle>
        <CardDescription>{t("attendanceHeatmap.subtitle")}</CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <TooltipProvider delayDuration={0}>
          <div
            className="grid w-max min-w-full gap-0.5 text-[11px]"
            style={{
              gridTemplateColumns: `minmax(110px, auto) repeat(${data.weeks.length}, minmax(13px, 1fr))`,
            }}
          >
            <div />
            {/* Month name on the first week of each month; exact weeks are in the cell tooltips. */}
            {data.weeks.map((w, i) => (
              <div key={w.start} className="text-muted-foreground overflow-visible pb-1 text-[10px] font-medium whitespace-nowrap">
                {i === 0 || w.start.slice(0, 7) !== data.weeks[i - 1].start.slice(0, 7) ? monthLabel(w.start) : ""}
              </div>
            ))}

            {data.groups.map((g) => (
              <Fragment key={g.groupId}>
                <div className="flex items-center truncate py-1 pr-2 font-medium">{g.groupName}</div>
                {g.cells.map((c, i) => (
                  <Tooltip key={i}>
                    <TooltipTrigger asChild>
                      <div className={`aspect-square rounded-[3px] ${cellClass(c.rate)}`} />
                    </TooltipTrigger>
                    <TooltipContent>
                      <div className="font-medium">{g.groupName}</div>
                      <div className="opacity-80">
                        {weekLabel(data.weeks[i].start)} – {weekLabel(data.weeks[i].end)}
                      </div>
                      <div>
                        {c.rate === null
                          ? t("attendanceHeatmap.noMeeting")
                          : t("attendanceHeatmap.presentStat", {
                              present: c.present,
                              total: c.sessions * g.memberCount,
                              rate: c.rate,
                            })}
                      </div>
                    </TooltipContent>
                  </Tooltip>
                ))}
              </Fragment>
            ))}
          </div>
        </TooltipProvider>
      </CardContent>
    </Card>
  )
}
