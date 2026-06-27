// Thin wrapper over the Telegram Bot API. No SDK — Pulse keeps deps lean and
// talks to the HTTP API with fetch, mirroring how the Gmail sync layer works.

const API_BASE = "https://api.telegram.org";

function botToken(): string {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  return token;
}

/** Call a Bot API method, throwing on a non-ok response. */
export async function callTelegram<T = unknown>(
  method: string,
  body?: Record<string, unknown>
): Promise<T> {
  const res = await fetch(`${API_BASE}/bot${botToken()}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const data = (await res.json()) as {
    ok: boolean;
    result?: T;
    description?: string;
  };
  if (!data.ok) {
    throw new Error(
      `Telegram ${method} failed: ${data.description ?? res.status}`
    );
  }
  return data.result as T;
}

/** Escape user/content text for Telegram's HTML parse mode. */
export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

const TELEGRAM_MAX = 4096;

/** Send an HTML message, truncating to Telegram's per-message limit. */
export async function sendMessage(
  chatId: string | number,
  text: string,
  extra?: Record<string, unknown>
): Promise<void> {
  const safe =
    text.length > TELEGRAM_MAX ? text.slice(0, TELEGRAM_MAX - 1) + "…" : text;
  await callTelegram("sendMessage", {
    chat_id: chatId,
    text: safe,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    ...extra,
  });
}
