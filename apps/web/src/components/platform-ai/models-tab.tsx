import { useState } from "react"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { ArrowDown, ArrowUp, ListPlus, Pencil, Plus, Trash2, X } from "lucide-react"
import type { AiModelResponse } from "@gembala/shared"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ConfirmDialog } from "@/components/platform-ai/confirm-dialog"
import { ModelDialog } from "@/components/platform-ai/model-dialog"
import { useAiFallback, useAiModels, useDeleteAiModel, useSetAiFallback, useUpdateAiModel } from "@/lib/queries"

const modelName = (m: AiModelResponse) => m.label ?? m.modelId

export function ModelsTab() {
  const { t } = useTranslation(["platformAi", "common"])
  const { data: models = [], isLoading } = useAiModels()
  const { data: fallback } = useAiFallback()
  const setFallback = useSetAiFallback()
  const update = useUpdateAiModel()
  const remove = useDeleteAiModel()
  const [editing, setEditing] = useState<AiModelResponse | "new" | null>(null)
  const [deleting, setDeleting] = useState<AiModelResponse | null>(null)
  const order = fallback?.models ?? []

  const fail = (err: unknown) => toast.error(err instanceof Error ? err.message : t("error"))

  const saveOrder = (ids: string[]) =>
    setFallback.mutate(ids, { onSuccess: () => toast.success(t("models.fallbackSaved")), onError: fail })

  const move = (index: number, delta: -1 | 1) => {
    const ids = order.map((m) => m.id)
    ;[ids[index], ids[index + delta]] = [ids[index + delta], ids[index]]
    saveOrder(ids)
  }

  const price = (m: AiModelResponse) =>
    m.inputPricePerMtok === null || m.outputPricePerMtok === null
      ? t("none")
      : t("models.price", { input: m.inputPricePerMtok.toFixed(2), output: m.outputPricePerMtok.toFixed(2) })

  const confirmDelete = async () => {
    if (!deleting) return
    try {
      await remove.mutateAsync(deleting.id)
      toast(t("models.deleted", { name: modelName(deleting) }))
      setDeleting(null)
    } catch (err) {
      fail(err)
    }
  }

  return (
    <div className="space-y-6">
      <section>
        <h2 className="font-medium">{t("models.fallbackTitle")}</h2>
        <p className="text-muted-foreground mb-3 text-sm">{t("models.fallbackHelp")}</p>
        <Card className="py-0">
          <CardContent className="p-0">
            {order.length === 0 ? (
              <p className="text-muted-foreground p-6 text-sm">{t("models.fallbackEmpty")}</p>
            ) : (
              <ol className="divide-y">
                {order.map((m, index) => (
                  <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="text-muted-foreground w-5 text-right text-sm tabular-nums">{index + 1}.</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{modelName(m)}</div>
                      <div className="text-muted-foreground truncate text-xs">
                        {m.providerName} · {m.modelId} · {price(m)}
                      </div>
                    </div>
                    {!m.enabled && <Badge variant="secondary">{t("models.disabled")}</Badge>}
                    <Button variant="ghost" size="icon-sm" aria-label={t("models.moveUp")} disabled={index === 0 || setFallback.isPending} onClick={() => move(index, -1)}>
                      <ArrowUp className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("models.moveDown")}
                      disabled={index === order.length - 1 || setFallback.isPending}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDown className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("models.removeFromFallback")}
                      disabled={setFallback.isPending}
                      onClick={() => saveOrder(order.filter((o) => o.id !== m.id).map((o) => o.id))}
                    >
                      <X className="size-4" />
                    </Button>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-medium">{t("models.allTitle")}</h2>
          <Button onClick={() => setEditing("new")}>
            <Plus className="size-4" /> {t("models.add")}
          </Button>
        </div>
        <Card className="py-0">
          <CardContent className="p-0">
            {isLoading ? (
              <p className="text-muted-foreground p-6 text-sm">{t("loading")}</p>
            ) : models.length === 0 ? (
              <p className="text-muted-foreground p-6 text-sm">{t("models.allEmpty")}</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("models.table.model")}</TableHead>
                    <TableHead>{t("models.table.provider")}</TableHead>
                    <TableHead>{t("models.table.price")}</TableHead>
                    <TableHead>{t("models.table.enabled")}</TableHead>
                    <TableHead className="text-right">{t("models.table.actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {models.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell>
                        <div className="font-medium">{modelName(m)}</div>
                        {m.label && <div className="text-muted-foreground font-mono text-xs">{m.modelId}</div>}
                      </TableCell>
                      <TableCell>{m.providerName}</TableCell>
                      <TableCell className="tabular-nums">{price(m)}</TableCell>
                      <TableCell>
                        <Checkbox
                          checked={m.enabled}
                          aria-label={t("models.table.enabled")}
                          onCheckedChange={(checked) => update.mutate({ id: m.id, input: { enabled: checked === true } }, { onError: fail })}
                        />
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          {m.fallbackPosition === null && (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={!m.enabled || setFallback.isPending}
                              onClick={() => saveOrder([...order.map((o) => o.id), m.id])}
                            >
                              <ListPlus className="size-4" /> {t("models.addToFallback")}
                            </Button>
                          )}
                          <Button variant="ghost" size="icon" aria-label={t("common:actions.edit")} onClick={() => setEditing(m)}>
                            <Pencil className="size-4" />
                          </Button>
                          <Button variant="ghost" size="icon" aria-label={t("common:actions.delete")} onClick={() => setDeleting(m)}>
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
      </section>

      {editing && <ModelDialog model={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        message={deleting ? t("models.confirmDelete", { name: modelName(deleting) }) : ""}
        pending={remove.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  )
}
