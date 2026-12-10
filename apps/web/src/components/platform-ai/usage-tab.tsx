import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { ChevronRight } from "lucide-react"
import type { AiUsageRow } from "@gembala/shared"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useAiOrgUsage, useAiUsage } from "@/lib/queries"

const RANGES = ["7", "30", "90"] as const
// The API's key for usage by a user who has since been deleted (sent with an empty label).
const DELETED_USER_KEY = "deleted"
type Range = (typeof RANGES)[number]

// UTC calendar days, matching how the API buckets usage; `to` is today, inclusive.
function rangeFor(days: Range): { from: string; to: string } {
  const to = new Date()
  const from = new Date(to.getTime() - (Number(days) - 1) * 24 * 60 * 60 * 1000)
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) }
}

function useFormatters() {
  const { i18n } = useTranslation()
  return useMemo(() => {
    const usd = new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 4 })
    const count = new Intl.NumberFormat(i18n.language, { notation: "compact", maximumFractionDigits: 1 })
    return { usd: (n: number) => usd.format(n), count: (n: number) => count.format(n) }
  }, [i18n.language])
}

function total(rows: AiUsageRow[]): AiUsageRow {
  const sum = (pick: (r: AiUsageRow) => number) => rows.reduce((acc, r) => acc + pick(r), 0)
  const calls = sum((r) => r.calls)
  return {
    key: "total",
    label: "",
    calls,
    errors: sum((r) => r.errors),
    inputTokens: sum((r) => r.inputTokens),
    outputTokens: sum((r) => r.outputTokens),
    costUsd: sum((r) => r.costUsd),
    unpricedCalls: sum((r) => r.unpricedCalls),
    avgLatencyMs: calls === 0 ? 0 : Math.round(sum((r) => r.avgLatencyMs * r.calls) / calls),
  }
}

function UsageTable({ rows, nameHeader, onOpen }: { rows: AiUsageRow[]; nameHeader: string; onOpen?: (row: AiUsageRow) => void }) {
  const { t } = useTranslation("platformAi")
  const fmt = useFormatters()
  if (rows.length === 0) return <p className="text-muted-foreground p-6 text-sm">{t("usage.empty")}</p>

  const cells = (r: AiUsageRow) => (
    <>
      <TableCell className="text-right tabular-nums">{fmt.count(r.calls)}</TableCell>
      <TableCell className="text-right tabular-nums">{fmt.count(r.errors)}</TableCell>
      <TableCell className="text-right tabular-nums">
        {fmt.count(r.inputTokens)} / {fmt.count(r.outputTokens)}
      </TableCell>
      <TableCell className="text-right tabular-nums">
        {fmt.usd(r.costUsd)}
        {r.unpricedCalls > 0 && (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="text-muted-foreground ml-0.5 cursor-help" aria-label={t("usage.unpriced", { count: r.unpricedCalls })}>
                *
              </span>
            </TooltipTrigger>
            <TooltipContent className="max-w-64">{t("usage.unpriced", { count: r.unpricedCalls })}</TooltipContent>
          </Tooltip>
        )}
      </TableCell>
      <TableCell className="text-right tabular-nums">{t("usage.latency", { ms: r.avgLatencyMs })}</TableCell>
    </>
  )

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{nameHeader}</TableHead>
          <TableHead className="text-right">{t("usage.table.calls")}</TableHead>
          <TableHead className="text-right">{t("usage.table.errors")}</TableHead>
          <TableHead className="text-right">{t("usage.table.tokens")}</TableHead>
          <TableHead className="text-right">{t("usage.table.cost")}</TableHead>
          <TableHead className="text-right">{t("usage.table.latency")}</TableHead>
          {onOpen && <TableHead className="w-10" />}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.key}>
            <TableCell className="font-medium">{r.key === DELETED_USER_KEY ? t("usage.deletedUser") : r.label}</TableCell>
            {cells(r)}
            {onOpen && (
              <TableCell>
                <Button variant="ghost" size="icon-sm" aria-label={`${t("usage.details")}: ${r.key === DELETED_USER_KEY ? t("usage.deletedUser") : r.label}`} onClick={() => onOpen(r)}>
                  <ChevronRight className="size-4" />
                </Button>
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
      {rows.length > 1 && (
        <TableFooter>
          <TableRow>
            <TableCell>{t("usage.total")}</TableCell>
            {cells(total(rows))}
            {onOpen && <TableCell />}
          </TableRow>
        </TableFooter>
      )}
    </Table>
  )
}

function OrgUsageSheet({ org, range, onClose }: { org: AiUsageRow | null; range: { from: string; to: string }; onClose: () => void }) {
  const { t } = useTranslation("platformAi")
  const { data, isLoading } = useAiOrgUsage(org?.key ?? null, range)
  return (
    <Sheet open={org !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-3xl">
        <SheetHeader>
          <SheetTitle>{t("usage.orgTitle", { name: org?.label ?? "" })}</SheetTitle>
          <SheetDescription>{t("usage.orgSubtitle", range)}</SheetDescription>
        </SheetHeader>
        {isLoading || !data ? (
          <p className="text-muted-foreground px-4 text-sm">{t("loading")}</p>
        ) : (
          <div className="space-y-6 px-4 pb-6">
            <section>
              <h3 className="mb-2 text-sm font-medium">{t("usage.byPerson")}</h3>
              <Card className="py-0">
                <CardContent className="p-0">
                  <UsageTable rows={data.byUser} nameHeader={t("usage.table.person")} />
                </CardContent>
              </Card>
            </section>
            <section>
              <h3 className="mb-2 text-sm font-medium">{t("usage.byModel")}</h3>
              <Card className="py-0">
                <CardContent className="p-0">
                  <UsageTable rows={data.byModel} nameHeader={t("usage.table.model")} />
                </CardContent>
              </Card>
            </section>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}

export function UsageTab() {
  const { t } = useTranslation("platformAi")
  const [days, setDays] = useState<Range>("30")
  const [groupBy, setGroupBy] = useState<"org" | "model">("org")
  const [openOrg, setOpenOrg] = useState<AiUsageRow | null>(null)
  const range = useMemo(() => rangeFor(days), [days])
  const { data, isLoading } = useAiUsage({ ...range, groupBy })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={groupBy} onValueChange={(v) => setGroupBy(v as "org" | "model")}>
          <TabsList>
            <TabsTrigger value="org">{t("usage.groupBy.org")}</TabsTrigger>
            <TabsTrigger value="model">{t("usage.groupBy.model")}</TabsTrigger>
          </TabsList>
        </Tabs>
        <Select value={days} onValueChange={(v) => setDays(v as Range)}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RANGES.map((r) => (
              <SelectItem key={r} value={r}>
                {t(`usage.range.${r}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card className="py-0">
        <CardContent className="p-0">
          {isLoading || !data ? (
            <p className="text-muted-foreground p-6 text-sm">{t("loading")}</p>
          ) : (
            <UsageTable
              rows={data.rows}
              nameHeader={groupBy === "org" ? t("usage.table.organization") : t("usage.table.model")}
              onOpen={groupBy === "org" ? setOpenOrg : undefined}
            />
          )}
        </CardContent>
      </Card>

      <OrgUsageSheet org={openOrg} range={range} onClose={() => setOpenOrg(null)} />
    </div>
  )
}
