import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { useConfirm } from "@/components/confirm-dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { LoadError } from "@/components/load-error"
import { PageHeader } from "@/components/page-header"
import { AddAssetDialog } from "@/components/add-asset-dialog"
import { EditAssetDialog } from "@/components/edit-asset-dialog"
import { useAuth } from "@/lib/auth"
import { useDeleteAsset, useAssets } from "@/lib/queries"

export function AssetsPage() {
  const { t } = useTranslation("assets")
  const [confirm, confirmDialog] = useConfirm()
  const { hasPermission } = useAuth()
  const canCreate = hasPermission("assets", "create")
  const canManage = hasPermission("assets", "update") || hasPermission("assets", "delete")
  const { data: assets = [], isSuccess, isLoadingError, refetch } = useAssets()
  const deleteAsset = useDeleteAsset()

  const remove = async (id: string, name: string) => {
    if (!(await confirm(t("common:confirm.deleteNamed", { name })))) return
    try {
      await deleteAsset.mutateAsync(id)
      toast(t("toast.removed", { name }))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("toast.deleteError"))
    }
  }

  return (
    <div>
      {confirmDialog}
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        action={canCreate ? <AddAssetDialog /> : undefined}
      />

      <Card className="py-0">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("table.name")}</TableHead>
                <TableHead>{t("table.category")}</TableHead>
                <TableHead>{t("table.description")}</TableHead>
                <TableHead>{t("table.status")}</TableHead>
                {canManage && <TableHead className="w-10" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {assets.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className="text-muted-foreground">{t(`category.${r.category}`)}</TableCell>
                  <TableCell className="text-muted-foreground max-w-xs truncate whitespace-normal">
                    {r.description || "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={r.isActive ? "success" : "muted"}>
                      {r.isActive ? t("status.active") : t("status.inactive")}
                    </Badge>
                  </TableCell>
                  {canManage && (
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="size-7">
                            <MoreHorizontal className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <EditAssetDialog
                            asset={r}
                            trigger={
                              <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                                <Pencil className="size-4" /> {t("menu.edit")}
                              </DropdownMenuItem>
                            }
                          />
                          <DropdownMenuItem variant="destructive" onClick={() => remove(r.id, r.name)}>
                            <Trash2 className="size-4" /> {t("menu.delete")}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {isLoadingError && <LoadError onRetry={refetch} />}
          {isSuccess && assets.length === 0 && (
            <div className="text-muted-foreground py-12 text-center">{t("empty")}</div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
