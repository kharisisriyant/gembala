import { useCallback, useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

export function ConfirmDialog({
  open,
  message,
  pending,
  onConfirm,
  onCancel,
}: {
  open: boolean
  message: string
  pending: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const { t } = useTranslation("common")
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("actions.delete")}</DialogTitle>
          <DialogDescription>{message}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            {t("actions.cancel")}
          </Button>
          <Button variant="destructive" disabled={pending} onClick={onConfirm}>
            {pending ? t("actions.deleting") : t("actions.delete")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// Promise-based confirm for one-off destructive actions:
//   const [confirm, confirmDialog] = useConfirm()
//   if (!(await confirm(t("…")))) return
// Render {confirmDialog} once in the component.
export function useConfirm(): [(message: string) => Promise<boolean>, ReactNode] {
  const [pending, setPending] = useState<{ message: string; resolve: (ok: boolean) => void } | null>(null)
  const confirm = useCallback((message: string) => new Promise<boolean>((resolve) => setPending({ message, resolve })), [])
  const settle = (ok: boolean) => {
    pending?.resolve(ok)
    setPending(null)
  }
  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      message={pending?.message ?? ""}
      pending={false}
      onConfirm={() => settle(true)}
      onCancel={() => settle(false)}
    />
  )
  return [confirm, dialog]
}
