// Dev-only long-poller. Telegram webhooks need a public HTTPS URL, which you
// don't have on localhost. This pulls updates with getUpdates and forwards each
// to your local webhook route, so the *exact* production handler runs.
//
//   1. npm run dev          (Next.js on :3000)
//   2. node scripts/telegram-poll.mjs
//
// Make sure no webhook is registered first (run: telegram-setup.mjs delete),
// since Telegram won't serve getUpdates while a webhook is active.
import { config } from "dotenv";
config();

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const target =
  process.env.WEBHOOK_URL ?? "http://localhost:3000/api/telegram/webhook";
if (!token) {
  console.error("TELEGRAM_BOT_TOKEN is not set");
  process.exit(1);
}

const api = (method, body) =>
  fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  }).then((r) => r.json());

console.log(`Polling Telegram → forwarding updates to ${target}`);
let offset = 0;
for (;;) {
  try {
    const res = await api("getUpdates", {
      offset,
      timeout: 30,
      allowed_updates: ["message"],
    });
    if (!res.ok) {
      console.error("getUpdates error:", res.description);
      await new Promise((r) => setTimeout(r, 2000));
      continue;
    }
    for (const update of res.result) {
      offset = update.update_id + 1;
      try {
        await fetch(target, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-telegram-bot-api-secret-token": secret ?? "",
          },
          body: JSON.stringify(update),
        });
        console.log("→ forwarded update", update.update_id, update.message?.text ?? "");
      } catch (e) {
        console.error("forward failed:", e.message);
      }
    }
  } catch (e) {
    console.error("poll loop error:", e.message);
    await new Promise((r) => setTimeout(r, 2000));
  }
}
