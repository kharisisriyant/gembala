// Shared HTML shell for every email we send: brand header, white card body,
// muted footer. Table-based with inline styles because email clients
// (Gmail, Outlook) drop <style> blocks and most modern CSS.

export const escapeHtml = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;")

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
const BRAND = "#15803d" // web --primary, darkened so white text passes WCAG AA
const TEXT = "#1f2937"
const MUTED = "#6b7280"
const BORDER = "#e5e7eb"
const PAGE_BG = "#f4f5f7"

export type EmailLayoutInput = {
  lang: string
  // Inbox preview line, hidden in the body.
  preheader?: string
  heading: string // plain text, escaped here
  content: string // trusted HTML built from emailParagraph / emailButton
  footer: string // trusted HTML
}

export function emailParagraph(html: string): string {
  return `<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:${TEXT}">${html}</p>`
}

export function emailButton(label: string, url: string): string {
  const href = escapeHtml(url)
  return (
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px"><tr>` +
    `<td bgcolor="${BRAND}" style="border-radius:8px">` +
    `<a href="${href}" target="_blank" style="display:inline-block;padding:12px 24px;font-family:${FONT};font-size:15px;font-weight:600;line-height:20px;color:#ffffff;text-decoration:none;border-radius:8px">${escapeHtml(label)}</a>` +
    `</td></tr></table>`
  )
}

// "Button not working?" fallback with the raw URL, for clients that block links.
export function emailLinkFallback(intro: string, url: string): string {
  const href = escapeHtml(url)
  return (
    `<p style="margin:0 0 16px;font-size:13px;line-height:20px;color:${MUTED}">${escapeHtml(intro)}<br>` +
    `<a href="${href}" target="_blank" style="color:${BRAND};word-break:break-all">${href}</a></p>`
  )
}

export function emailFooterLink(label: string, url: string): string {
  return `<a href="${escapeHtml(url)}" target="_blank" style="color:${MUTED};text-decoration:underline">${escapeHtml(label)}</a>`
}

export function renderEmailLayout(input: EmailLayoutInput): string {
  const preheader = input.preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${escapeHtml(input.preheader)}</div>`
    : ""
  return (
    `<!doctype html><html lang="${escapeHtml(input.lang)}"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light">` +
    `<title>${escapeHtml(input.heading)}</title></head>` +
    `<body style="margin:0;padding:0;background:${PAGE_BG};font-family:${FONT};-webkit-text-size-adjust:100%">${preheader}` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${PAGE_BG}" style="background:${PAGE_BG}"><tr><td align="center" style="padding:32px 16px">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">` +
    // Header
    `<tr><td style="padding:0 8px 20px;font-family:${FONT};font-size:22px;font-weight:700;letter-spacing:-0.3px;color:${BRAND}">Gembala</td></tr>` +
    // Card
    `<tr><td bgcolor="#ffffff" style="background:#ffffff;border:1px solid ${BORDER};border-top:4px solid ${BRAND};border-radius:12px;padding:32px;font-family:${FONT}">` +
    `<h1 style="margin:0 0 16px;font-size:20px;line-height:28px;font-weight:700;color:${TEXT}">${escapeHtml(input.heading)}</h1>` +
    input.content +
    `</td></tr>` +
    // Footer
    `<tr><td style="padding:20px 8px 0;font-family:${FONT};font-size:12px;line-height:18px;color:${MUTED}">${input.footer}` +
    `<p style="margin:12px 0 0;color:${MUTED}">Gembala</p></td></tr>` +
    `</table></td></tr></table></body></html>`
  )
}
