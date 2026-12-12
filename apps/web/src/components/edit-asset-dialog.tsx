import { useState } from "react"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import type { AssetCategory, AssetResponse } from "@gembala/shared"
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
import { Checkbox } from "@/components/ui/checkbox"
import { AssetCategorySelect } from "@/components/asset-category-select"
import { useUpdateAsset } from "@/lib/queries"

export function EditAssetDialog({
  asset,
  trigger,
}: {
  asset: AssetResponse
  trigger: React.ReactNode
}) {
  const { t } = useTranslation("assets")
  const updateAsset = useUpdateAsset()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(asset.name)
  const [category, setCategory] = useState<AssetCategory>(asset.category)
  const [description, setDescription] = useState(asset.description)
  const [isActive, setIsActive] = useState(asset.isActive)

  const onOpenChange = (v: boolean) => {
    if (v) {
      setName(asset.name)
      setCategory(asset.category)
      setDescription(asset.description)
      setIsActive(asset.isActive)
    }
    setOpen(v)
  }

  const save = async () => {
    try {
      await updateAsset.mutateAsync({
        id: asset.id,
        name,
        category,
        description,
        isActive,
      })
      toast.success(t("edit.success", { name }))
      setOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("edit.error"))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("edit.title")}</DialogTitle>
          <DialogDescription>{t("edit.description")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="grid gap-2">
            <Label htmlFor="edit-asset-name">{t("edit.nameLabel")}</Label>
            <Input id="edit-asset-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label>{t("edit.categoryLabel")}</Label>
            <AssetCategorySelect value={category} onChange={setCategory} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="edit-asset-description">{t("edit.descriptionLabel")}</Label>
            <Textarea
              id="edit-asset-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <label className="flex cursor-pointer items-center gap-2">
            <Checkbox checked={isActive} onCheckedChange={(c) => setIsActive(c === true)} />
            <span className="text-sm">{t("edit.activeLabel")}</span>
          </label>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t("common:actions.cancel")}</Button>
          </DialogClose>
          <Button onClick={save} disabled={!name || updateAsset.isPending}>
            {updateAsset.isPending ? t("common:actions.saving") : t("edit.saveChanges")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
