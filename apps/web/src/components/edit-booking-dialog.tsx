import { useState } from "react"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import type { BookingResponse } from "@gembala/shared"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useAuth } from "@/lib/auth"
import { useUpdateBooking } from "@/lib/queries"
import { toLocalInputValue } from "@/lib/helpers"

const fieldsOf = (b: BookingResponse) => ({
  title: b.title,
  startAt: toLocalInputValue(b.startAt),
  endAt: toLocalInputValue(b.endAt),
  borrowerName: b.borrowerName,
  borrowerContact: b.borrowerContact,
  notes: b.notes,
})

// For standalone bookings; one that belongs to an event is edited through the event.
export function EditBookingDialog({ booking, trigger }: { booking: BookingResponse; trigger: React.ReactNode }) {
  const { t } = useTranslation("bookings")
  const needsApproval = !useAuth().hasPermission("bookings", "update")
  const updateBooking = useUpdateBooking()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(() => fieldsOf(booking))
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))

  const onOpenChange = (v: boolean) => {
    if (v) setForm(fieldsOf(booking))
    setOpen(v)
  }

  const save = async () => {
    const before = fieldsOf(booking)
    try {
      await updateBooking.mutateAsync({
        id: booking.id,
        title: form.title,
        // The inputs drop seconds, so send times only when they were edited.
        ...(form.startAt !== before.startAt ? { startAt: new Date(form.startAt) } : {}),
        ...(form.endAt !== before.endAt ? { endAt: new Date(form.endAt) } : {}),
        borrowerName: form.borrowerName,
        borrowerContact: form.borrowerContact,
        notes: form.notes,
      })
      toast.success(t("edit.success", { title: form.title }))
      setOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("edit.error"))
    }
  }

  const ready = form.title && form.startAt && form.endAt && form.borrowerName.trim()
  const notice =
    needsApproval && booking.status === "confirmed"
      ? t("edit.reapproval")
      : needsApproval && booking.status === "rejected"
        ? t("edit.resubmit")
        : null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("edit.title")}</DialogTitle>
          <DialogDescription>{notice ?? t("edit.description")}</DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] space-y-4 overflow-y-auto py-2">
          <div className="grid gap-2">
            <Label htmlFor="edit-booking-title">{t("add.titleLabel")}</Label>
            <Input id="edit-booking-title" value={form.title} onChange={(e) => set({ title: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="edit-booking-start">{t("add.startsLabel")}</Label>
              <Input
                id="edit-booking-start"
                type="datetime-local"
                value={form.startAt}
                onChange={(e) => set({ startAt: e.target.value })}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-booking-end">{t("add.endsLabel")}</Label>
              <Input
                id="edit-booking-end"
                type="datetime-local"
                value={form.endAt}
                onChange={(e) => set({ endAt: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="edit-booking-borrower">{t("add.borrowerLabel")}</Label>
              <Input
                id="edit-booking-borrower"
                value={form.borrowerName}
                onChange={(e) => set({ borrowerName: e.target.value })}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-booking-contact">{t("add.contactLabel")}</Label>
              <Input
                id="edit-booking-contact"
                value={form.borrowerContact}
                onChange={(e) => set({ borrowerContact: e.target.value })}
              />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="edit-booking-notes">{t("add.notesLabel")}</Label>
            <Textarea id="edit-booking-notes" value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t("common:actions.cancel")}</Button>
          </DialogClose>
          <Button onClick={save} disabled={!ready || updateBooking.isPending}>
            {updateBooking.isPending ? t("common:actions.saving") : t("common:actions.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
