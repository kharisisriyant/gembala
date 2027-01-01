import { useState } from "react"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Plus } from "lucide-react"
import type { BookingResourceRef } from "@gembala/shared"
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useAuth } from "@/lib/auth"
import { useAssets, useCreateBooking, useMembers, useRooms } from "@/lib/queries"

const NO_MEMBER = "__none__"

export function AddBookingDialog() {
  const { t } = useTranslation("bookings")
  const { me, hasPermission } = useAuth()
  // Without approval rights this is a request, usually for oneself.
  const needsApproval = !hasPermission("bookings", "update")
  const ownName = needsApproval ? (me?.user.name ?? "") : ""
  const { data: rooms = [] } = useRooms()
  const { data: assets = [] } = useAssets()
  const { data: members = [] } = useMembers()
  const createBooking = useCreateBooking()
  const [open, setOpen] = useState(false)
  const [resource, setResource] = useState("") // "room:<id>" | "asset:<id>"
  const [title, setTitle] = useState("")
  const [startAt, setStartAt] = useState("")
  const [endAt, setEndAt] = useState("")
  const [memberId, setMemberId] = useState(NO_MEMBER)
  const [borrowerName, setBorrowerName] = useState(ownName)
  const [borrowerContact, setBorrowerContact] = useState("")
  const [notes, setNotes] = useState("")

  const reset = () => {
    setResource("")
    setTitle("")
    setStartAt("")
    setEndAt("")
    setMemberId(NO_MEMBER)
    setBorrowerName(ownName)
    setBorrowerContact("")
    setNotes("")
  }

  const pickMember = (id: string) => {
    setMemberId(id)
    const member = members.find((m) => m.id === id)
    if (member) {
      setBorrowerName(member.name)
      if (!borrowerContact) setBorrowerContact(member.phone || member.email)
    }
  }

  const save = async () => {
    const [type, id] = resource.split(":")
    try {
      await createBooking.mutateAsync({
        resource: { type, id } as BookingResourceRef,
        title,
        startAt: new Date(startAt),
        endAt: new Date(endAt),
        memberId: memberId === NO_MEMBER ? null : memberId,
        borrowerName,
        borrowerContact,
        notes,
      })
      toast.success(t(needsApproval ? "add.requestSuccess" : "add.success", { title }))
      reset()
      setOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("add.error"))
    }
  }

  const ready = resource && title && startAt && endAt && borrowerName.trim()

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="size-4" /> {t(needsApproval ? "add.requestTrigger" : "add.trigger")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t(needsApproval ? "add.requestTitle" : "add.title")}</DialogTitle>
          <DialogDescription>{t(needsApproval ? "add.requestDescription" : "add.description")}</DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] space-y-4 overflow-y-auto py-2">
          <div className="grid gap-2">
            <Label>{t("add.resourceLabel")}</Label>
            <Select value={resource} onValueChange={setResource}>
              <SelectTrigger>
                <SelectValue placeholder={t("add.resourcePlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                {rooms.some((r) => r.isActive) && (
                  <SelectGroup>
                    <SelectLabel>{t("add.roomsGroup")}</SelectLabel>
                    {rooms
                      .filter((r) => r.isActive)
                      .map((r) => (
                        <SelectItem key={r.id} value={`room:${r.id}`}>
                          {r.name}
                        </SelectItem>
                      ))}
                  </SelectGroup>
                )}
                {assets.some((a) => a.isActive) && (
                  <SelectGroup>
                    <SelectLabel>{t("add.assetsGroup")}</SelectLabel>
                    {assets
                      .filter((a) => a.isActive)
                      .map((a) => (
                        <SelectItem key={a.id} value={`asset:${a.id}`}>
                          {a.name}
                        </SelectItem>
                      ))}
                  </SelectGroup>
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="booking-title">{t("add.titleLabel")}</Label>
            <Input
              id="booking-title"
              placeholder={t("add.titlePlaceholder")}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="booking-start">{t("add.startsLabel")}</Label>
              <Input id="booking-start" type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="booking-end">{t("add.endsLabel")}</Label>
              <Input id="booking-end" type="datetime-local" value={endAt} onChange={(e) => setEndAt(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-2">
            <Label>{t("add.memberLabel")}</Label>
            <Select value={memberId} onValueChange={pickMember}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_MEMBER}>{t("add.noMember")}</SelectItem>
                {members.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="booking-borrower">{t("add.borrowerLabel")}</Label>
              <Input
                id="booking-borrower"
                placeholder={t("add.borrowerPlaceholder")}
                value={borrowerName}
                onChange={(e) => setBorrowerName(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="booking-contact">{t("add.contactLabel")}</Label>
              <Input
                id="booking-contact"
                placeholder={t("add.contactPlaceholder")}
                value={borrowerContact}
                onChange={(e) => setBorrowerContact(e.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="booking-notes">{t("add.notesLabel")}</Label>
            <Textarea id="booking-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t("common:actions.cancel")}</Button>
          </DialogClose>
          <Button onClick={save} disabled={!ready || createBooking.isPending}>
            {createBooking.isPending ? t("add.adding") : t(needsApproval ? "add.requestSubmit" : "add.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
