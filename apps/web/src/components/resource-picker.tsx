import { useTranslation } from "react-i18next"
import type { BookingResourceRef } from "@gembala/shared"
import { Checkbox } from "@/components/ui/checkbox"
import { useAssets, useRooms } from "@/lib/queries"

const same = (a: BookingResourceRef, b: BookingResourceRef) => a.type === b.type && a.id === b.id

// Check the rooms and assets an event needs. Inactive ones are offered only when
// the event already has them, so they can be unchecked but not newly picked.
export function ResourcePicker({
  value,
  onChange,
}: {
  value: BookingResourceRef[]
  onChange: (value: BookingResourceRef[]) => void
}) {
  const { t } = useTranslation("events")
  const { data: rooms = [] } = useRooms()
  const { data: assets = [] } = useAssets()

  const options = [
    ...rooms.map((r) => ({ type: "room" as const, id: r.id, name: r.name, isActive: r.isActive })),
    ...assets.map((a) => ({ type: "asset" as const, id: a.id, name: a.name, isActive: a.isActive })),
  ].filter((o) => o.isActive || value.some((v) => same(v, o)))

  const toggle = (ref: BookingResourceRef, on: boolean) =>
    onChange(on ? [...value, { type: ref.type, id: ref.id }] : value.filter((v) => !same(v, ref)))

  if (options.length === 0) return <p className="text-muted-foreground text-sm">{t("resources.empty")}</p>

  return (
    <div className="grid max-h-40 gap-2 overflow-y-auto rounded-md border p-3">
      {options.map((o) => (
        <label key={`${o.type}:${o.id}`} className="flex cursor-pointer items-center gap-2">
          <Checkbox checked={value.some((v) => same(v, o))} onCheckedChange={(c) => toggle(o, c === true)} />
          <span className="text-sm">{o.name}</span>
          <span className="text-muted-foreground text-xs">{t(`resources.${o.type}`)}</span>
        </label>
      ))}
    </div>
  )
}
