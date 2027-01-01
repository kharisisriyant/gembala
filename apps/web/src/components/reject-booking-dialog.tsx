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
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useUpdateBooking } from "@/lib/queries"

export function RejectBookingDialog({ booking, trigger }: { booking: BookingResponse; trigger: React.ReactNode }) {
  const { t } = useTranslation("bookings")
  const updateBooking = useUpdateBooking()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState("")

  const onOpenChange = (v: boolean) => {
    if (v) setReason("")
    setOpen(v)
  }

  const save = async () => {
    try {
      await updateBooking.mutateAsync({ id: booking.id, status: "rejected", decisionNote: reason })
      toast(t("reject.success"))
      setOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("toast.updateError"))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("reject.title")}</DialogTitle>
          <DialogDescription>{t("reject.description", { title: booking.title })}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 py-2">
          <Label htmlFor="booking-reject-reason">{t("reject.reasonLabel")}</Label>
          <Textarea
            id="booking-reject-reason"
            rows={3}
            maxLength={500}
            placeholder={t("reject.reasonPlaceholder")}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t("common:actions.cancel")}</Button>
          </DialogClose>
          <Button variant="destructive" onClick={save} disabled={updateBooking.isPending}>
            {updateBooking.isPending ? t("common:actions.saving") : t("reject.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
