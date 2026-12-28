import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"

export function PageLoading({ className }: { className?: string }) {
  const { t } = useTranslation()
  return (
    <div role="status" className={cn("text-muted-foreground flex items-center justify-center text-sm", className)}>
      {t("loading")}
    </div>
  )
}
