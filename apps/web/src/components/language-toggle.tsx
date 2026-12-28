import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/lib/auth"
import { useUpdateLocale } from "@/lib/queries"

export function LanguageToggle() {
  const { i18n, t } = useTranslation()
  const { me } = useAuth()
  const updateLocale = useUpdateLocale()
  const current = i18n.language.split("-")[0] === "en" ? "en" : "id"
  const next = current === "id" ? "en" : "id"

  const toggle = () => {
    void i18n.changeLanguage(next)
    // Signed in: save it so notifications and emails use the same language.
    if (me) updateLocale.mutate({ locale: next }, { onError: () => toast.error(t("language.saveFailed")) })
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggle}
      aria-label={t("language.toggle")}
      title={t("language.toggle")}
    >
      <span className="text-xs font-semibold uppercase">{current}</span>
    </Button>
  )
}
