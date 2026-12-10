import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import { PageHeader } from "@/components/page-header"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ModelsTab } from "@/components/platform-ai/models-tab"
import { ProvidersTab } from "@/components/platform-ai/providers-tab"
import { UsageTab } from "@/components/platform-ai/usage-tab"

const TABS = ["providers", "models", "usage"] as const
type Tab = (typeof TABS)[number]

// Platform admins only (see RequirePlatformAdmin in App.tsx). The tab lives in
// the URL so a refresh or a shared link opens the same tab.
export function PlatformAiPage() {
  const { t } = useTranslation("platformAi")
  const [params, setParams] = useSearchParams()
  const requested = params.get("tab")
  const tab: Tab = TABS.includes(requested as Tab) ? (requested as Tab) : "providers"

  return (
    <div>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <Tabs value={tab} onValueChange={(value) => setParams({ tab: value }, { replace: true })}>
        <TabsList className="mb-4">
          {TABS.map((id) => (
            <TabsTrigger key={id} value={id}>
              {t(`tabs.${id}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="providers">
          <ProvidersTab />
        </TabsContent>
        <TabsContent value="models">
          <ModelsTab />
        </TabsContent>
        <TabsContent value="usage">
          <UsageTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}
