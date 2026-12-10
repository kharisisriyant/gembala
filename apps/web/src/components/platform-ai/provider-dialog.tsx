import { useState } from "react"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import type { AiProviderResponse } from "@gembala/shared"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useCreateAiProvider, useUpdateAiProvider } from "@/lib/queries"

// Add (provider = null) or edit a provider. On edit the key field starts empty:
// leaving it blank keeps the stored key, unless the base URL changes.
export function ProviderDialog({ provider, onClose }: { provider: AiProviderResponse | null; onClose: () => void }) {
  const { t } = useTranslation(["platformAi", "common"])
  const create = useCreateAiProvider()
  const update = useUpdateAiProvider()
  const [name, setName] = useState(provider?.name ?? "")
  const [baseUrl, setBaseUrl] = useState(provider?.baseUrl ?? "")
  const [apiKey, setApiKey] = useState("")
  const pending = create.isPending || update.isPending
  // A key is only kept for the host it was entered for, so a new URL needs it again.
  const urlChanged = provider !== null && baseUrl.trim().replace(/\/+$/, "") !== provider.baseUrl
  const keyRequired = provider === null || urlChanged
  const canSave = name.trim() !== "" && baseUrl.trim() !== "" && (!keyRequired || apiKey !== "")

  const save = async () => {
    try {
      if (provider) {
        await update.mutateAsync({ id: provider.id, input: { name: name.trim(), baseUrl: baseUrl.trim(), ...(apiKey ? { apiKey } : {}) } })
      } else {
        await create.mutateAsync({ name: name.trim(), baseUrl: baseUrl.trim(), apiKey })
      }
      toast.success(t("providers.form.saved", { name: name.trim() }))
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("error"))
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{provider ? t("providers.form.editTitle", { name: provider.name }) : t("providers.form.addTitle")}</DialogTitle>
          <DialogDescription>{t("providers.form.description")}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4 py-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (canSave && !pending) void save()
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="ai-provider-name">{t("providers.form.name")}</Label>
            <Input id="ai-provider-name" placeholder={t("providers.form.namePlaceholder")} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ai-provider-url">{t("providers.form.baseUrl")}</Label>
            <Input
              id="ai-provider-url"
              type="url"
              placeholder={t("providers.form.baseUrlPlaceholder")}
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ai-provider-key">{t("providers.form.apiKey")}</Label>
            <Input
              id="ai-provider-key"
              type="password"
              autoComplete="off"
              placeholder="sk-…"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
            <p className="text-muted-foreground text-xs">
              {provider === null
                ? t("providers.form.apiKeyHint")
                : urlChanged
                  ? t("providers.form.apiKeyRequiredForUrl")
                  : t("providers.form.apiKeyKeep", { last4: provider.apiKeyLast4 })}
            </p>
          </div>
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
