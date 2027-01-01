import { Fragment, useState } from "react"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Info, Plus } from "lucide-react"
import { permissionActionSchema, permissionResourceSchema, type RoleResponse } from "@gembala/shared"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useCreateRole, useUpdateRole } from "@/lib/queries"

const RESOURCES = permissionResourceSchema.options
const ACTIONS = permissionActionSchema.options

export function RoleFormDialog({
  role,
  trigger,
}: {
  role?: RoleResponse
  trigger?: React.ReactNode
}) {
  const { t } = useTranslation("roles")
  const createRole = useCreateRole()
  const updateRole = useUpdateRole()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(role?.name ?? "")
  const [description, setDescription] = useState(role?.description ?? "")
  const [perms, setPerms] = useState<Set<string>>(new Set(role?.permissions ?? []))
  const [explained, setExplained] = useState<string | null>(null)

  const onOpenChange = (v: boolean) => {
    if (v) {
      setName(role?.name ?? "")
      setDescription(role?.description ?? "")
      setPerms(new Set(role?.permissions ?? []))
      setExplained(null)
    }
    setOpen(v)
  }

  const toggle = (key: string) =>
    setPerms((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const save = async () => {
    try {
      const input = { name, description, permissions: [...perms] }
      if (role) {
        await updateRole.mutateAsync({ id: role.id, ...input })
        toast.success(t("dialog.successUpdated", { name }))
      } else {
        await createRole.mutateAsync(input)
        toast.success(t("dialog.successCreated", { name }))
      }
      setOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("dialog.error"))
    }
  }

  const saving = createRole.isPending || updateRole.isPending

  const resourceLabels: Record<string, string> = {
    members: t("common:nav.members"),
    groups: t("common:nav.groups"),
    households: t("permissions.resources.households"),
    tags: t("common:nav.tags"),
    invites: t("common:nav.invites"),
    rooms: t("common:nav.rooms"),
    assets: t("permissions.resources.assets"),
    bookings: t("permissions.resources.bookings"),
    events: t("common:nav.events"),
    scheduling: t("common:nav.scheduling"),
    care_requests: t("common:nav.careRequests"),
    journey: t("common:nav.journey"),
    courses: t("common:nav.courses"),
  }

  const actionLabels: Record<string, string> = {
    create: t("permissions.actions.create"),
    read: t("permissions.actions.read"),
    update: t("permissions.actions.update"),
    delete: t("permissions.actions.delete"),
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <Plus className="size-4" /> {t("dialog.trigger")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{role ? t("dialog.editTitle") : t("dialog.title")}</DialogTitle>
          <DialogDescription>{t("dialog.description")}</DialogDescription>
        </DialogHeader>
        <div className="max-h-[65vh] space-y-4 overflow-y-auto py-2 pr-1">
          <div className="grid gap-2">
            <Label htmlFor="role-name">{t("dialog.nameLabel")}</Label>
            <Input id="role-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="role-description">{t("dialog.descriptionLabel")}</Label>
            <Textarea
              id="role-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label>{t("dialog.permissionsLabel")}</Label>
            <div className="overflow-hidden rounded-md border">
              <table className="w-full text-sm">
                <thead className="bg-muted/40">
                  <tr>
                    <th className="p-2 text-left font-medium">{t("dialog.resourceHeader")}</th>
                    {ACTIONS.map((a) => (
                      <th key={a} className="p-2 text-center font-medium capitalize">
                        {actionLabels[a]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {RESOURCES.map((resource) => (
                    <Fragment key={resource}>
                      <tr className="border-t">
                        <td className="p-2">
                          <span className="flex items-center gap-1">
                            <span className="capitalize">{resourceLabels[resource]}</span>
                            {/* Tooltips don't open on touch screens, so each row can also be expanded. */}
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-muted-foreground size-6"
                              aria-label={t("dialog.explain", { resource: resourceLabels[resource] })}
                              aria-expanded={explained === resource}
                              onClick={() => setExplained(explained === resource ? null : resource)}
                            >
                              <Info className="size-3.5" />
                            </Button>
                          </span>
                        </td>
                        {ACTIONS.map((action) => {
                          const key = `${resource}:${action}`
                          const help = t(`permissions.help.${resource}.${action}`)
                          return (
                            <Tooltip key={key}>
                              {/* The cell is the trigger: on the checkbox itself, the tooltip's
                                  data-state would replace the one that styles it as checked. */}
                              <TooltipTrigger asChild>
                                <td className="p-2 text-center">
                                  <Checkbox
                                    aria-label={`${resourceLabels[resource]}: ${actionLabels[action]}`}
                                    aria-description={help}
                                    checked={perms.has(key)}
                                    onCheckedChange={() => toggle(key)}
                                  />
                                </td>
                              </TooltipTrigger>
                              <TooltipContent className="max-w-64">{help}</TooltipContent>
                            </Tooltip>
                          )
                        })}
                      </tr>
                      {explained === resource && (
                        <tr className="bg-muted/40">
                          <td colSpan={ACTIONS.length + 1} className="px-2 pb-2">
                            <dl className="space-y-1 text-xs">
                              {ACTIONS.map((action) => (
                                <div key={action}>
                                  <dt className="inline font-medium capitalize">{actionLabels[action]}: </dt>
                                  <dd className="text-muted-foreground inline">
                                    {t(`permissions.help.${resource}.${action}`)}
                                  </dd>
                                </div>
                              ))}
                            </dl>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-muted-foreground text-xs">{t("dialog.permissionsHint")}</p>
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t("common:actions.cancel")}</Button>
          </DialogClose>
          <Button onClick={save} disabled={!name || saving}>
            {saving ? t("common:actions.saving") : role ? t("dialog.saveChanges") : t("dialog.createRole")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
