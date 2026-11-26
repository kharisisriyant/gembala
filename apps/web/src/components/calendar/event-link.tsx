import type { EventResponse } from "@gembala/shared"
import { EditEventDialog } from "@/components/edit-event-dialog"
import { useAuth } from "@/lib/auth"

// Opens the edit dialog for users who can update events; plain block otherwise.
export function EventLink({
  event,
  className,
  style,
  children,
}: {
  event: EventResponse
  className?: string
  style?: React.CSSProperties
  children: React.ReactNode
}) {
  const { hasPermission } = useAuth()
  if (!hasPermission("events", "update")) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    )
  }
  return (
    <EditEventDialog
      event={event}
      trigger={
        <button type="button" className={className} style={style}>
          {children}
        </button>
      }
    />
  )
}
