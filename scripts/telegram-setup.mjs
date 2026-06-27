// Register / inspect / remove the Telegram webhook.
//
//   node scripts/telegram-setup.mjs info
//   node scripts/telegram-setup.mjs set https://your-app.vercel.app
//   node scripts/telegram-setup.mjs delete
//
// The webhook URL is "<base>/api/telegram/webhook" and is registered with the
// secret token from TELEGRAM_WEBHOOK_SECRET so the endpoint can verify callers.
import { config } from "dotenv";
config();

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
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

const [cmd, base] = process.argv.slice(2);

if (cmd === "set") {
  if (!base) {
    console.error("Usage: telegram-setup.mjs set <https-base-url>");
    process.exit(1);
  }
  const url = `${base.replace(/\/$/, "")}/api/telegram/webhook`;
  const res = await api("setWebhook", {
    url,
    secret_token: secret || undefined,
    allowed_updates: ["message"],
    drop_pending_updates: true,
  });
  console.log(JSON.stringify({ url, ...res }, null, 2));
} else if (cmd === "delete") {
  console.log(JSON.stringify(await api("deleteWebhook", { drop_pending_updates: true }), null, 2));
} else {
  const [me, info] = await Promise.all([api("getMe"), api("getWebhookInfo")]);
  console.log(JSON.stringify({ me: me.result, webhook: info.result }, null, 2));
}
