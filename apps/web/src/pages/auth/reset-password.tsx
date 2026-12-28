import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { apiFetch } from "@/lib/api"
import { AuthShell } from "./auth-shell"

export function ResetPasswordPage() {
  const { t } = useTranslation("auth")
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const token = params.get("token") ?? ""
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password !== confirm) {
      toast.error(t("resetPassword.mismatch"))
      return
    }
    setBusy(true)
    try {
      await apiFetch<void>("/auth/reset-password", { method: "POST", body: { token, password } })
      toast.success(t("resetPassword.updated"), { description: t("resetPassword.updatedDescription") })
      navigate("/login", { replace: true })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("resetPassword.error"))
    } finally {
      setBusy(false)
    }
  }

  if (!token) {
    return (
      <AuthShell title={t("resetPassword.invalidTitle")} description={t("resetPassword.invalidDescription")}>
        <Button asChild className="w-full">
          <Link to="/forgot-password">{t("resetPassword.requestNew")}</Link>
        </Button>
      </AuthShell>
    )
  }

  return (
    <AuthShell title={t("resetPassword.title")} description={t("resetPassword.description")}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-2">
          <Label htmlFor="password">{t("passwordNew")}</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="confirm">{t("passwordConfirm")}</Label>
          <Input
            id="confirm"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? t("resetPassword.updating") : t("resetPassword.update")}
        </Button>
      </form>
    </AuthShell>
  )
}
