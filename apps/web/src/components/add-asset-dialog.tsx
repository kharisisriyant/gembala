import { useState } from "react"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Plus } from "lucide-react"
import type { AssetCategory } from "@gembala/shared"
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
import { AssetCategorySelect } from "@/components/asset-category-select"
import { useCreateAsset } from "@/lib/queries"

export function AddAssetDialog() {
  const { t } = useTranslation("assets")
  const createAsset = useCreateAsset()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [category, setCategory] = useState<AssetCategory>("other")
  const [description, setDescription] = useState("")

  const save = async () => {
    try {
      await createAsset.mutateAsync({
        name,
        category,
        description,
        isActive: true,
      })
      toast.success(t("add.success", { name }))
      setName("")
      setCategory("other")
      setDescription("")
      setOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("add.error"))
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="size-4" /> {t("add.trigger")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("add.title")}</DialogTitle>
          <DialogDescription>{t("add.description")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="grid gap-2">
            <Label htmlFor="asset-name">{t("add.nameLabel")}</Label>
            <Input
              id="asset-name"
              placeholder={t("add.namePlaceholder")}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label>{t("add.categoryLabel")}</Label>
            <AssetCategorySelect value={category} onChange={setCategory} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="asset-description">{t("add.descriptionLabel")}</Label>
            <Textarea
              id="asset-description"
              placeholder={t("add.descriptionPlaceholder")}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t("common:actions.cancel")}</Button>
          </DialogClose>
          <Button onClick={save} disabled={!name || createAsset.isPending}>
            {createAsset.isPending ? t("add.adding") : t("add.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
