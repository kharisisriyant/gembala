import i18next from "i18next"

export function initials(name: string): string {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()
}

// Locale for user-facing dates: follows the UI language (default i18next instance).
export function dateLocale(lang: string = i18next.language ?? "en"): string {
  return lang.startsWith("id") ? "id-ID" : "en-GB"
}

// Short formats drop the year only when it's the current one, so "10 Jan" is never ambiguous.
const yearIfOther = (d: Date): Intl.DateTimeFormatOptions =>
  d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }

export function formatDate(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString(dateLocale(), {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

export function formatShort(iso: string): string {
  const d = new Date(iso + "T00:00:00")
  return d.toLocaleDateString(dateLocale(), { weekday: "short", day: "numeric", month: "short", ...yearIfOther(d) })
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleString(dateLocale(), {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...yearIfOther(d),
    hour: "2-digit",
    minute: "2-digit",
  })
}

// Converts an ISO timestamp to the value shape <input type="datetime-local"> expects
// (local time, "YYYY-MM-DDTHH:mm"). The inverse — new Date(value) — is how it's read back.
export function toLocalInputValue(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
