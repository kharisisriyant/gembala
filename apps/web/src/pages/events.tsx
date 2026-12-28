import { Fragment } from "react"
import { toast } from "sonner"
import { resourceNames } from "@/lib/event-resources"
import { useTranslation } from "react-i18next"
import { MoreHorizontal, Pencil, Trash2, MapPin, Globe } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { useConfirm } from "@/components/confirm-dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { LoadError } from "@/components/load-error"
import { PageHeader } from "@/components/page-header"
import { AddEventDialog } from "@/components/add-event-dialog"
import { EditEventDialog } from "@/components/edit-event-dialog"
import { useAuth } from "@/lib/auth"
import { useDeleteEvent, useEvents } from "@/lib/queries"
import { formatDateTime } from "@/lib/helpers"

export function EventsPage() {
  const { t } = useTranslation("events")
  const [confirm, confirmDialog] = useConfirm()
  const { hasPermission } = useAuth()
  const canCreate = hasPermission("events", "create")
  const canManage = hasPermission("events", "update") || hasPermission("events", "delete")
  const { data: events = [], isSuccess, isLoadingError, refetch } = useEvents()
  // Upcoming first (soonest on top), then past events (most recent on top) under a divider.
  const now = Date.now()
  const upcoming = events.filter((e) => Date.parse(e.endAt) >= now).sort((a, b) => a.startAt.localeCompare(b.startAt))
  const past = events.filter((e) => Date.parse(e.endAt) < now).sort((a, b) => b.startAt.localeCompare(a.startAt))
  const deleteEvent = useDeleteEvent()

  const remove = async (id: string, title: string) => {
    if (!(await confirm(t("common:confirm.deleteNamed", { name: title })))) return
    try {
      await deleteEvent.mutateAsync(id)
      toast(t("toast.removed", { title }))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("toast.deleteError"))
    }
  }

  return (
    <div>
      {confirmDialog}
      <PageHeader
        title={t("page.title")}
        subtitle={t("page.subtitle")}
        action={canCreate ? <AddEventDialog /> : undefined}
      />

      <Card className="py-0">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("table.event")}</TableHead>
                <TableHead>{t("table.starts")}</TableHead>
                <TableHead>{t("table.ends")}</TableHead>
                <TableHead>{t("table.room")}</TableHead>
                <TableHead>{t("table.visibility")}</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...upcoming, ...past].map((e, i) => (
                <Fragment key={e.id}>
                  {i === upcoming.length && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={6} className="text-muted-foreground bg-muted/30 py-1.5 text-xs font-medium uppercase">
                        {t("page.past")}
                      </TableCell>
                    </TableRow>
                  )}
                  <TableRow className={i >= upcoming.length ? "opacity-60" : undefined}>
                    <TableCell className="font-medium">{e.title}</TableCell>
                    <TableCell className="text-muted-foreground">{formatDateTime(e.startAt)}</TableCell>
                    <TableCell className="text-muted-foreground">{formatDateTime(e.endAt)}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {e.resources.length > 0 ? (
                        <span className="flex items-center gap-1">
                          <MapPin className="size-3.5" /> {resourceNames(e)}
                        </span>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell>
                      {e.isPublic ? (
                        <Badge variant="info" className="gap-1">
                          <Globe className="size-3" /> {t("visibility.public")}
                        </Badge>
                      ) : (
                        <Badge variant="muted">{t("visibility.internal")}</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {canManage && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="size-7">
                              <MoreHorizontal className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <EditEventDialog
                              event={e}
                              trigger={
                                <DropdownMenuItem onSelect={(ev) => ev.preventDefault()}>
                                  <Pencil className="size-4" /> {t("actions.editEvent")}
                                </DropdownMenuItem>
                              }
                            />
                            <DropdownMenuItem variant="destructive" onClick={() => remove(e.id, e.title)}>
                              <Trash2 className="size-4" /> {t("actions.deleteEvent")}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </TableCell>
                  </TableRow>
                </Fragment>
              ))}
            </TableBody>
          </Table>
          {isLoadingError && <LoadError onRetry={refetch} />}
          {isSuccess && events.length === 0 && (
            <div className="text-muted-foreground py-12 text-center">{t("empty")}</div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
