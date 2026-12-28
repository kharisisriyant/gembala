import { emailButton, emailFooterLink, emailParagraph, escapeHtml, renderEmailLayout } from "../mail/email-layout"
import type { NotificationLocale } from "./notifications.catalog"

const COPY = {
  en: {
    open: "Open",
    why: "You received this because of your notification settings in Gembala.",
    preferences: "Manage notification preferences",
    unsubscribe: "Unsubscribe from these emails",
  },
  id: {
    open: "Buka",
    why: "Anda menerima email ini karena pengaturan notifikasi Anda di Gembala.",
    preferences: "Kelola preferensi notifikasi",
    unsubscribe: "Berhenti berlangganan email ini",
  },
} as const

export type EmailInput = {
  title: string
  body: string
  link: string | null // absolute URL on our web origin
  locale: NotificationLocale
  preferencesUrl: string
  unsubscribeUrl: string | null // null for categories users cannot opt out of
}

// HTML + plain text from the content stored on the notification, so a retry
// produces the same message (TP-3).
export function renderEmail(input: EmailInput): { subject: string; html: string; text: string } {
  const c = COPY[input.locale]
  const footerLinks = [
    emailFooterLink(c.preferences, input.preferencesUrl),
    input.unsubscribeUrl ? emailFooterLink(c.unsubscribe, input.unsubscribeUrl) : null,
  ].filter(Boolean).join(" &middot; ")
  const html = renderEmailLayout({
    lang: input.locale,
    preheader: input.body,
    heading: input.title,
    content:
      emailParagraph(escapeHtml(input.body).replaceAll("\n", "<br>")) +
      (input.link ? emailButton(c.open, input.link) : ""),
    footer: `<p style="margin:0 0 8px">${c.why}</p><p style="margin:0">${footerLinks}</p>`,
  })
  const text = [
    input.title,
    "",
    input.body,
    input.link ? `\n${c.open}: ${input.link}` : "",
    "",
    "--",
    c.why,
    `${c.preferences}: ${input.preferencesUrl}`,
    input.unsubscribeUrl ? `${c.unsubscribe}: ${input.unsubscribeUrl}` : "",
  ].filter((line, i, all) => line !== "" || all[i - 1] !== "").join("\n")
  return { subject: input.title, html, text }
}
