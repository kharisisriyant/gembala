import { useState } from "react"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Ban, Check, MoreHorizontal, Pencil, RotateCcw, Trash2, X } from "lucide-react"
import type { BookingResponse, BookingStatus } from "@gembala/shared"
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
import { EditBookingDialog } from "@/components/edit-booking-dialog"
import { RejectBookingDialog } from "@/components/reject-booking-dialog"
import { useAuth } from "@/lib/auth"
import { useBookings, useDeleteBooking, useUpdateBooking } from "@/lib/queries"
import { formatDateTime } from "@/lib/helpers"

type TypeFilter = "all" | "room" | "asset"

const STATUS_BADGE = {
  pending: "warning",
  confirmed: "success",
  rejected: "destructive",
  cancelled: "muted",
} as const satisfies Record<BookingStatus, string>

export function BookingsPage() {
  const { t } = useTranslation("bookings")
  const [confirm, confirmDialog] = useConfirm()
  const { me, hasPermission } = useAuth()
  const canCreate = hasPermission("bookings", "create")
  // Approvers decide on requests and change any booking; others change their own.
  const isApprover = hasPermission("bookings", "update")
  const canDelete = hasPermission("bookings", "delete")
  const { data: bookings = [], isSuccess, isLoadingError, refetch } = useBookings()
  const updateBooking = useUpdateBooking()
  const deleteBooking = useDeleteBooking()
  const [type, setType] = useState<TypeFilter>("all")
  const [onlyPending, setOnlyPending] = useState(false)
  const [onlyMine, setOnlyMine] = useState(false)
  const [showClosed, setShowClosed] = useState(false)

  const isMine = (b: BookingResponse) => b.createdBy !== null && b.createdBy.id === me?.user.id

  const rows = bookings.filter(
    (b) =>
      (type === "all" || b.resource.type === type) &&
      (!onlyMine || isMine(b)) &&
      (onlyPending ? b.status === "pending" : showClosed || b.status === "pending" || b.status === "confirmed"),
  )

  const setStatus = async (b: BookingResponse, status: BookingStatus, done: string) => {
    try {
      await updateBooking.mutateAsync({ id: b.id, status })
      toast(done)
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
          <Checkbox checked={onlyPending} onCheckedChange={(c) => setOnlyPending(c === true)} />
          <span className="text-sm">{t("filters.pending")}</span>
        </label>
        <label className="flex cursor-pointer items-center gap-2">
          <Checkbox checked={onlyMine} onCheckedChange={(c) => setOnlyMine(c === true)} />
          <span className="text-sm">{t("filters.mine")}</span>
        </label>
        <label className="flex cursor-pointer items-center gap-2">
          <Checkbox
            checked={showClosed}
            disabled={onlyPending}
            onCheckedChange={(c) => setShowClosed(c === true)}
          />
          <span className="text-sm">{t("filters.showClosed")}</span>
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
                <TableHead className="w-10" />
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
                    {b.createdBy && b.createdBy.name !== b.borrowerName && (
                      <div className="text-xs">{t("enteredBy", { name: b.createdBy.name })}</div>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_BADGE[b.status]}>{t(`status.${b.status}`)}</Badge>
                    {b.decisionNote && (
                      <div className="text-muted-foreground mt-1 max-w-56 text-xs whitespace-normal">{b.decisionNote}</div>
                    )}
                  </TableCell>
                  <TableCell>
                    {(isApprover || isMine(b) || canDelete) && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7"
                            aria-label={t("menu.open", { title: b.title })}
                          >
                            <MoreHorizontal className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {isApprover && (b.status === "pending" || b.status === "rejected") && (
                            <DropdownMenuItem onClick={() => setStatus(b, "confirmed", t("toast.approved"))}>
                              <Check className="size-4" /> {t("menu.approve")}
                            </DropdownMenuItem>
                          )}
                          {isApprover && b.status === "pending" && (
                            <RejectBookingDialog
                              booking={b}
                              trigger={
                                <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                                  <X className="size-4" /> {t("menu.reject")}
                                </DropdownMenuItem>
                              }
                            />
                          )}
                          {(isApprover || isMine(b)) && !b.eventId && b.status !== "cancelled" && (
                            <EditBookingDialog
                              booking={b}
                              trigger={
                                <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                                  <Pencil className="size-4" /> {t("menu.edit")}
                                </DropdownMenuItem>
                              }
                            />
                          )}
                          {(isApprover || isMine(b)) && (b.status === "pending" || b.status === "confirmed") && (
                            <DropdownMenuItem onClick={() => setStatus(b, "cancelled", t("toast.cancelled"))}>
                              <Ban className="size-4" /> {t("menu.cancel")}
                            </DropdownMenuItem>
                          )}
                          {isApprover && b.status === "cancelled" && (
                            <DropdownMenuItem onClick={() => setStatus(b, "confirmed", t("toast.restored"))}>
                              <RotateCcw className="size-4" /> {t("menu.restore")}
                            </DropdownMenuItem>
                          )}
                          {!isApprover && isMine(b) && (b.status === "cancelled" || b.status === "rejected") && (
                            <DropdownMenuItem onClick={() => setStatus(b, "pending", t("toast.requestedAgain"))}>
                              <RotateCcw className="size-4" /> {t("menu.requestAgain")}
                            </DropdownMenuItem>
                          )}
                          {canDelete && (
                            <DropdownMenuItem variant="destructive" onClick={() => remove(b.id)}>
                              <Trash2 className="size-4" /> {t("menu.delete")}
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </TableCell>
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
