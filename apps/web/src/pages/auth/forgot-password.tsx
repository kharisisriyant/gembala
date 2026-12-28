import { useState } from "react"
import { Trans, useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { apiFetch } from "@/lib/api"
import { AuthShell } from "./auth-shell"

export function ForgotPasswordPage() {
  const { t, i18n } = useTranslation("auth")
  const [email, setEmail] = useState("")
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await apiFetch<void>("/auth/forgot-password", { method: "POST", body: { email, locale: i18n.language.startsWith("en") ? "en" : "id" } })
      setSent(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("forgotPassword.error"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title={t("forgotPassword.title")}
      description={t("forgotPassword.description")}
      footer={
        <Link to="/login" className="text-foreground font-medium hover:underline">
          {t("backToSignIn")}
        </Link>
      }
    >
      {sent ? (
        <p className="text-sm">
          <Trans
            t={t}
            i18nKey="forgotPassword.sent"
            values={{ email }}
            components={{ email: <span className="font-medium" /> }}
          />
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-2">
            <Label htmlFor="email">{t("email")}</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? t("forgotPassword.sending") : t("forgotPassword.send")}
          </Button>
        </form>
      )}
    </AuthShell>
  )
}
