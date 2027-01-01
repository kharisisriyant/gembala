// Thin Telegram Bot API sender. Classification only; callers decide what to do.
export type TelegramSendResult =
  | { ok: true; messageId: string }
  | { ok: false; status: number; description: string; retryAfterMs?: number }

export const TELEGRAM_MAX_TEXT = 4096

export async function sendTelegramMessage(
  token: string,
  params: {
    chatId: string
    text: string
    parseMode?: "HTML" | "Markdown"
    buttonUrl?: string
    buttonText?: string
    // One row of buttons that come back to the webhook as a callback_query (data is at most 64 bytes).
    callbackButtons?: { text: string; data: string }[]
  },
): Promise<TelegramSendResult> {
  let res: Response
  try {
    res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: params.chatId,
        text: params.text,
        disable_web_page_preview: true,
        ...(params.parseMode ? { parse_mode: params.parseMode } : {}),
        ...(params.buttonUrl ? { reply_markup: { inline_keyboard: [[{ text: params.buttonText ?? "Open", url: params.buttonUrl }]] } } : {}),
        ...(params.callbackButtons
          ? { reply_markup: { inline_keyboard: [params.callbackButtons.map((b) => ({ text: b.text, callback_data: b.data }))] } }
          : {}),
      }),
    })
  } catch (err) {
    return { ok: false, status: 0, description: err instanceof Error ? err.message : String(err) }
  }
  let data: { ok?: boolean; description?: string; result?: { message_id?: number }; parameters?: { retry_after?: number } } = {}
  try {
    data = await res.json()
  } catch {
    /* non-JSON error page */
  }
  if (res.ok && data.ok) return { ok: true, messageId: String(data.result?.message_id ?? "") }
  const retryAfter = data.parameters?.retry_after
  return {
    ok: false,
    status: res.status,
    description: data.description ?? res.statusText,
    retryAfterMs: retryAfter ? retryAfter * 1000 : undefined,
  }
}

// Stops the spinner on a tapped button and takes the buttons away. Cosmetic, so
// failures are ignored: the action itself is guarded by the agent.
export async function closeTelegramButtons(token: string, query: { id: string; chatId: string; messageId: number }): Promise<void> {
  const post = (method: string, body: object) =>
    fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  await Promise.allSettled([
    post("answerCallbackQuery", { callback_query_id: query.id }),
    post("editMessageReplyMarkup", { chat_id: query.chatId, message_id: query.messageId, reply_markup: { inline_keyboard: [] } }),
  ])
}

export const escapeTelegramHtml = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")

// Telegram counts characters after entity parsing, but stay well inside the cap
// on the raw HTML so a long body can never be rejected.
export function clampTelegramText(text: string): string {
  return text.length <= TELEGRAM_MAX_TEXT ? text : `${text.slice(0, TELEGRAM_MAX_TEXT - 1)}…`
}

// Splits a long reply into messages Telegram accepts, at a line break or space
// when there is one in the second half of the chunk. Nothing but the
// whitespace at the cut is dropped.
export function splitTelegramText(text: string, max: number = TELEGRAM_MAX_TEXT): string[] {
  const parts: string[] = []
  let rest = text.trim()
  while (rest.length > max) {
    const window = rest.slice(0, max + 1)
    let cut = window.lastIndexOf("\n")
    if (cut < max / 2) cut = window.lastIndexOf(" ")
    if (cut < max / 2) {
      cut = max
      // Don't cut an emoji in half.
      if (/[\uD800-\uDBFF]/.test(rest[cut - 1])) cut--
    }
    parts.push(rest.slice(0, cut).trimEnd())
    rest = rest.slice(cut).trimStart()
  }
  if (rest) parts.push(rest)
  return parts
}
