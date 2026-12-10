import { useState } from "react"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Pencil, Plus, PlugZap, Trash2 } from "lucide-react"
import type { AiProviderResponse } from "@gembala/shared"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ConfirmDialog } from "@/components/platform-ai/confirm-dialog"
import { ProviderDialog } from "@/components/platform-ai/provider-dialog"
import { useAiProviders, useDeleteAiProvider, useTestAiProvider, useUpdateAiProvider } from "@/lib/queries"

export function ProvidersTab() {
  const { t } = useTranslation(["platformAi", "common"])
  const { data: providers = [], isLoading } = useAiProviders()
  const update = useUpdateAiProvider()
  const test = useTestAiProvider()
  const remove = useDeleteAiProvider()
  const [editing, setEditing] = useState<AiProviderResponse | "new" | null>(null)
  const [deleting, setDeleting] = useState<AiProviderResponse | null>(null)
  const [testingId, setTestingId] = useState<string | null>(null)

  const fail = (err: unknown) => toast.error(err instanceof Error ? err.message : t("error"))

  const runTest = async (provider: AiProviderResponse) => {
    setTestingId(provider.id)
    try {
      const result = await test.mutateAsync(provider.id)
      if (result.ok) toast.success(t("providers.testOk", { name: provider.name }))
      else toast.error(t("providers.testFailed", { name: provider.name, status: result.httpStatus ?? "—", error: result.error }))
    } catch (err) {
      fail(err)
    } finally {
      setTestingId(null)
    }
  }

  const setEnabled = (provider: AiProviderResponse, enabled: boolean) =>
    update.mutate({ id: provider.id, input: { enabled } }, { onError: fail })

  const confirmDelete = async () => {
    if (!deleting) return
    try {
      await remove.mutateAsync(deleting.id)
      toast(t("providers.deleted", { name: deleting.name }))
      setDeleting(null)
    } catch (err) {
      fail(err)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setEditing("new")}>
          <Plus className="size-4" /> {t("providers.add")}
        </Button>
      </div>

      <Card className="py-0">
        <CardContent className="p-0">
          {isLoading ? (
            <p className="text-muted-foreground p-6 text-sm">{t("loading")}</p>
          ) : providers.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">{t("providers.empty")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("providers.table.name")}</TableHead>
                  <TableHead>{t("providers.table.baseUrl")}</TableHead>
                  <TableHead>{t("providers.table.key")}</TableHead>
                  <TableHead>{t("providers.table.enabled")}</TableHead>
                  <TableHead className="text-right">{t("providers.table.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {providers.map((provider) => (
                  <TableRow key={provider.id}>
                    <TableCell className="font-medium">{provider.name}</TableCell>
                    <TableCell className="text-muted-foreground max-w-64 truncate font-mono text-xs">{provider.baseUrl}</TableCell>
                    <TableCell className="font-mono text-xs">••••{provider.apiKeyLast4}</TableCell>
                    <TableCell>
                      <Checkbox
                        checked={provider.enabled}
                        aria-label={t("providers.table.enabled")}
                        onCheckedChange={(checked) => setEnabled(provider, checked === true)}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button variant="outline" size="sm" disabled={testingId === provider.id} onClick={() => runTest(provider)}>
                          <PlugZap className="size-4" /> {testingId === provider.id ? t("providers.testing") : t("providers.test")}
                        </Button>
                        <Button variant="ghost" size="icon" aria-label={t("common:actions.edit")} onClick={() => setEditing(provider)}>
                          <Pencil className="size-4" />
                        </Button>
                        <Button variant="ghost" size="icon" aria-label={t("common:actions.delete")} onClick={() => setDeleting(provider)}>
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {editing && <ProviderDialog provider={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        message={deleting ? t("providers.confirmDelete", { name: deleting.name }) : ""}
        pending={remove.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  )
}
