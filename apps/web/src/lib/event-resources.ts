import type { EventResponse } from "@gembala/shared"

// The rooms and assets an event has booked, as one label ("Main Hall, Projector").
export const resourceNames = (event: EventResponse): string => event.resources.map((r) => r.name).join(", ")
