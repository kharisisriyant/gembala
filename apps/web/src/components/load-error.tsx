import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"

// Shown in place of content whose first load failed, so a failure never reads as "nothing here".
export function LoadError({ onRetry }: { onRetry: () => unknown }) {
  const { t } = useTranslation()
  return (
    <div role="alert" className="flex flex-col items-center gap-3 py-12 text-center">
      <p className="text-muted-foreground">{t("errors.load")}</p>
      <Button variant="outline" size="sm" onClick={() => void onRetry()}>
        {t("errors.retry")}
      </Button>
    </div>
  )
}
