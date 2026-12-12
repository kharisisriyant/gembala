import { useTranslation } from "react-i18next"
import { assetCategorySchema, type AssetCategory } from "@gembala/shared"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export function AssetCategorySelect({
  value,
  onChange,
}: {
  value: AssetCategory
  onChange: (value: AssetCategory) => void
}) {
  const { t } = useTranslation("assets")
  return (
    <Select value={value} onValueChange={(v) => onChange(v as AssetCategory)}>
      <SelectTrigger>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {assetCategorySchema.options.map((c) => (
          <SelectItem key={c} value={c}>
            {t(`category.${c}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
