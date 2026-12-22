import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import type { InvitePreviewResponse } from "@gembala/shared"
import { GoogleButton, OrDivider } from "@/components/google-button"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { TagList } from "@/components/tag"
import { API_URL, apiFetch } from "@/lib/api"
import { useAuth } from "@/lib/auth"
import { useAuthConfig } from "@/lib/queries"
import { AuthShell } from "./auth-shell"

export function AcceptInvitePage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { acceptInvite } = useAuth()
  const token = params.get("token") ?? ""
  const [name, setName] = useState("")
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const { t } = useTranslation("auth")
  const { data: authConfig } = useAuthConfig()

  const { data: invite, isLoading, error } = useQuery({
    queryKey: ["invite-preview", token],
    queryFn: () => apiFetch<InvitePreviewResponse>(`/invites/token/${token}`),
    enabled: Boolean(token),
    retry: false,
  })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await acceptInvite({ token, name, password })
      toast.success(t("acceptInvite.welcome", { org: invite?.orgName }))
      navigate("/dashboard", { replace: true })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("acceptInvite.error"))
    } finally {
      setBusy(false)
    }
  }

  if (!token || error) {
    return (
      <AuthShell title={t("acceptInvite.invalidTitle")} description={t("acceptInvite.invalidDescription")}>
        <Button asChild className="w-full" variant="outline">
          <Link to="/login">{t("signIn")}</Link>
        </Button>
      </AuthShell>
    )
  }

  if (isLoading || !invite) {
    return (
      <AuthShell title={t("acceptInvite.checkingTitle")} description={t("acceptInvite.checkingDescription")}>
        <p className="text-muted-foreground text-sm">{t("common:loading")}</p>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title={t("acceptInvite.title", { org: invite.orgName })}
      description={t("acceptInvite.description", { roles: invite.roles.map((r) => r.name).join(", "), email: invite.email })}
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <div className="text-muted-foreground mb-2 text-xs font-medium uppercase">{t("acceptInvite.scope")}</div>
          <TagList tags={invite.scopeTags} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="name">{t("name")}</Label>
          <Input id="name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="password">{t("passwordChoose")}</Label>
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
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? t("acceptInvite.joining") : t("acceptInvite.join")}
        </Button>
      </form>
      {authConfig?.googleSignIn && (
        <div className="mt-4 space-y-4">
          <OrDivider />
          <GoogleButton href={`${API_URL}/auth/google?invite=${encodeURIComponent(token)}`} />
          <p className="text-muted-foreground text-center text-xs">{t("google.inviteHint", { email: invite.email })}</p>
        </div>
      )}
    </AuthShell>
  )
}
