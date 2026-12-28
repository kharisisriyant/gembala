import { useState } from "react"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Ban, MoreHorizontal, RotateCcw, Trash2 } from "lucide-react"
import type { BookingResponse } from "@gembala/shared"
import { Card, CardContent } from "@/components/ui/card"
import { useConfirm } from "@/components/confirm-dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { LoadError } from "@/components/load-error"
import { PageHeader } from "@/components/page-header"
import { AddBookingDialog } from "@/components/add-booking-dialog"
import { useAuth } from "@/lib/auth"
import { useBookings, useDeleteBooking, useUpdateBooking } from "@/lib/queries"
import { formatDateTime } from "@/lib/helpers"

type TypeFilter = "all" | "room" | "asset"

export function BookingsPage() {
  const { t } = useTranslation("bookings")
  const [confirm, confirmDialog] = useConfirm()
  const { hasPermission } = useAuth()
  const canCreate = hasPermission("bookings", "create")
  const canUpdate = hasPermission("bookings", "update")
  const canDelete = hasPermission("bookings", "delete")
  const { data: bookings = [], isSuccess, isLoadingError, refetch } = useBookings()
  const updateBooking = useUpdateBooking()
  const deleteBooking = useDeleteBooking()
  const [type, setType] = useState<TypeFilter>("all")
  const [showCancelled, setShowCancelled] = useState(false)

  const rows = bookings.filter(
    (b) => (type === "all" || b.resource.type === type) && (showCancelled || b.status === "confirmed"),
  )

  const setStatus = async (b: BookingResponse, status: "confirmed" | "cancelled") => {
    try {
      await updateBooking.mutateAsync({ id: b.id, status })
      toast(t(status === "cancelled" ? "toast.cancelled" : "toast.restored"))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("toast.updateError"))
    }
  }

  const remove = async (id: string) => {
    if (!(await confirm(t("common:confirm.deleteThis")))) return
    try {
      await deleteBooking.mutateAsync(id)
      toast(t("toast.removed"))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("toast.deleteError"))
    }
  }

  return (
    <div>
      {confirmDialog}
      <PageHeader title={t("title")} subtitle={t("subtitle")} action={canCreate ? <AddBookingDialog /> : undefined} />

      <div className="mb-4 flex flex-wrap items-center gap-4">
        <Tabs value={type} onValueChange={(v) => setType(v as TypeFilter)}>
          <TabsList>
            <TabsTrigger value="all">{t("filters.all")}</TabsTrigger>
            <TabsTrigger value="room">{t("filters.rooms")}</TabsTrigger>
            <TabsTrigger value="asset">{t("filters.assets")}</TabsTrigger>
          </TabsList>
        </Tabs>
        <label className="flex cursor-pointer items-center gap-2">
          <Checkbox checked={showCancelled} onCheckedChange={(c) => setShowCancelled(c === true)} />
          <span className="text-sm">{t("filters.showCancelled")}</span>
        </label>
      </div>

      <Card className="py-0">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("table.resource")}</TableHead>
                <TableHead>{t("table.title")}</TableHead>
                <TableHead>{t("table.when")}</TableHead>
                <TableHead>{t("table.borrower")}</TableHead>
                <TableHead>{t("table.status")}</TableHead>
                {(canUpdate || canDelete) && <TableHead className="w-10" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((b) => (
                <TableRow key={b.id}>
                  <TableCell>
                    <div className="font-medium">{b.resource.name}</div>
                    <div className="text-muted-foreground text-xs">{t(`resourceType.${b.resource.type}`)}</div>
                  </TableCell>
                  <TableCell>{b.title}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDateTime(b.startAt)} – {formatDateTime(b.endAt)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {b.eventId ? t("forEvent") : b.borrowerName}
                    {b.borrowerContact && <div className="text-xs">{b.borrowerContact}</div>}
                  </TableCell>
                  <TableCell>
                    <Badge variant={b.status === "confirmed" ? "success" : "muted"}>{t(`status.${b.status}`)}</Badge>
                  </TableCell>
                  {(canUpdate || canDelete) && (
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="size-7">
                            <MoreHorizontal className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {canUpdate && b.status === "confirmed" && (
                            <DropdownMenuItem onClick={() => setStatus(b, "cancelled")}>
                              <Ban className="size-4" /> {t("menu.cancel")}
                            </DropdownMenuItem>
                          )}
                          {canUpdate && b.status === "cancelled" && (
                            <DropdownMenuItem onClick={() => setStatus(b, "confirmed")}>
                              <RotateCcw className="size-4" /> {t("menu.restore")}
                            </DropdownMenuItem>
                          )}
                          {canDelete && (
                            <DropdownMenuItem variant="destructive" onClick={() => remove(b.id)}>
                              <Trash2 className="size-4" /> {t("menu.delete")}
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {isLoadingError && <LoadError onRetry={refetch} />}
          {isSuccess && rows.length === 0 && <div className="text-muted-foreground py-12 text-center">{t("empty")}</div>}
        </CardContent>
      </Card>
    </div>
  )
}
