import type { BookingResourceRef, EventResponse } from "@gembala/shared"

// The rooms and assets an event has booked, as one label ("Main Hall, Projector").
export const resourceNames = (event: EventResponse): string => event.resources.map((r) => r.name).join(", ")

export const eventRoomId = (event: EventResponse): string | undefined =>
  event.resources.find((r) => r.type === "room")?.id

export const eventUsesRoom = (event: EventResponse, roomId: string): boolean =>
  event.resources.some((r) => r.type === "room" && r.id === roomId)

// Swaps the event's room for `roomId` (or removes it) and keeps its assets, so
// editing the room never drops other bookings.
export function withRoom(event: EventResponse, roomId: string | null): BookingResourceRef[] {
  const kept = event.resources.filter((r) => r.type !== "room").map(({ type, id }) => ({ type, id }))
  return roomId ? [{ type: "room", id: roomId }, ...kept] : kept
}
