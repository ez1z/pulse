import type { NextApiRequest, NextApiResponse } from "next";
import { handleUpdate, type TelegramUpdate } from "@/lib/telegram/handlers";

/**
 * Telegram webhook receiver. Telegram POSTs each update here. We verify the
 * secret token Telegram echoes back (set when the webhook was registered) so
 * the endpoint can't be driven by anyone who guesses the URL.
 *
 * Always respond 200 quickly: a non-200 makes Telegram retry the same update.
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const expected = process.env.TELEGRAM_WEBHOOK_SECRET;
  const provided = req.headers["x-telegram-bot-api-secret-token"];
  if (expected && provided !== expected) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    await handleUpdate(req.body as TelegramUpdate);
  } catch (err) {
    // Swallow errors so Telegram doesn't hammer us with retries; log for triage.
    console.error("[telegram] update failed:", err);
  }

  return res.status(200).json({ ok: true });
}
