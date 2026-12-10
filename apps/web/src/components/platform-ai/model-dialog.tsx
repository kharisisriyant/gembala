import { useState } from "react"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import type { AiModelResponse } from "@gembala/shared"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useAiCatalog, useAiProviders, useCreateAiModel, useUpdateAiModel } from "@/lib/queries"

const toPrice = (value: string) => (value.trim() === "" ? null : Number(value))
const fromPrice = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value))

// Add (model = null) or edit a model. When adding, the model id field suggests the
// provider's own catalog and fills in its prices; typing any id still works.
export function ModelDialog({ model, onClose }: { model: AiModelResponse | null; onClose: () => void }) {
  const { t } = useTranslation(["platformAi", "common"])
  const { data: providers = [] } = useAiProviders()
  const create = useCreateAiModel()
  const update = useUpdateAiModel()
  const [providerId, setProviderId] = useState<string | null>(model?.providerId ?? null)
  const [modelId, setModelId] = useState(model?.modelId ?? "")
  const [label, setLabel] = useState(model?.label ?? "")
  const [inputPrice, setInputPrice] = useState(fromPrice(model?.inputPricePerMtok))
  const [outputPrice, setOutputPrice] = useState(fromPrice(model?.outputPricePerMtok))
  const catalog = useAiCatalog(model ? null : providerId)
  const catalogModels = catalog.data?.models ?? []
  const pending = create.isPending || update.isPending
  const pricesValid = [inputPrice, outputPrice].every((p) => p.trim() === "" || Number(p) >= 0)
  const canSave = pricesValid && (model !== null || (providerId !== null && modelId.trim() !== ""))

  const pickModelId = (value: string) => {
    setModelId(value)
    const match = catalogModels.find((m) => m.modelId === value)
    if (match) {
      setInputPrice(fromPrice(match.inputPricePerMtok))
      setOutputPrice(fromPrice(match.outputPricePerMtok))
    }
  }

  const save = async () => {
    const prices = { inputPricePerMtok: toPrice(inputPrice), outputPricePerMtok: toPrice(outputPrice) }
    const name = label.trim() || modelId.trim()
    try {
      if (model) await update.mutateAsync({ id: model.id, input: { label: label.trim() || null, ...prices } })
      else await create.mutateAsync({ providerId: providerId!, modelId: modelId.trim(), label: label.trim() || null, ...prices })
      toast.success(t("models.form.saved", { name }))
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("error"))
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{model ? t("models.form.editTitle", { name: model.label ?? model.modelId }) : t("models.form.addTitle")}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4 py-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (canSave && !pending) void save()
          }}
        >
          {!model && (
            <>
              <div className="grid gap-2">
                <Label htmlFor="ai-model-provider">{t("models.form.provider")}</Label>
                <Select value={providerId ?? undefined} onValueChange={setProviderId}>
                  <SelectTrigger id="ai-model-provider" className="w-full">
                    <SelectValue placeholder={t("models.form.providerPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {providers.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="ai-model-id">{t("models.form.modelId")}</Label>
                <Input
                  id="ai-model-id"
                  list="ai-model-catalog"
                  autoComplete="off"
                  placeholder={t("models.form.modelIdPlaceholder")}
                  value={modelId}
                  onChange={(e) => pickModelId(e.target.value)}
                />
                <datalist id="ai-model-catalog">
                  {catalogModels.map((m) => (
                    <option key={m.modelId} value={m.modelId} />
                  ))}
                </datalist>
                {providerId && (
                  <p className="text-muted-foreground text-xs">
                    {catalog.isLoading
                      ? t("models.form.catalogLoading")
                      : catalog.isError
                        ? t("models.form.catalogFailed", { error: catalog.error.message })
                        : t("models.form.catalogHint", { count: catalogModels.length })}
                  </p>
                )}
              </div>
            </>
          )}
          <div className="grid gap-2">
            <Label htmlFor="ai-model-label">{t("models.form.label")}</Label>
            <Input id="ai-model-label" value={label} onChange={(e) => setLabel(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="ai-model-input-price">{t("models.form.inputPrice")}</Label>
              <Input id="ai-model-input-price" type="number" min={0} step="any" value={inputPrice} onChange={(e) => setInputPrice(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="ai-model-output-price">{t("models.form.outputPrice")}</Label>
              <Input id="ai-model-output-price" type="number" min={0} step="any" value={outputPrice} onChange={(e) => setOutputPrice(e.target.value)} />
            </div>
          </div>
          <p className="text-muted-foreground text-xs">{t("models.form.priceHint")}</p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("common:actions.cancel")}
            </Button>
            <Button type="submit" disabled={!canSave || pending}>
              {pending ? t("common:actions.saving") : t("common:actions.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
