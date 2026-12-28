import { Component, type ErrorInfo, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"

function CrashMessage() {
  const { t } = useTranslation()
  return (
    <div role="alert" className="flex min-h-64 flex-col items-center justify-center gap-3 p-4 text-center">
      <h1 className="text-xl font-semibold">{t("errors.crashTitle")}</h1>
      <p className="text-muted-foreground">{t("errors.crashBody")}</p>
      <Button onClick={() => window.location.reload()}>{t("errors.reload")}</Button>
    </div>
  )
}

// Give it a `key` that changes on navigation, so leaving a broken page clears the error.
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack)
  }

  render() {
    return this.state.failed ? <CrashMessage /> : this.props.children
  }
}
