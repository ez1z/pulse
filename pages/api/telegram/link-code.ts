import type { NextApiRequest, NextApiResponse } from "next";
import { randomInt } from "crypto";
import { requireUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";

const CODE_TTL_MS = 15 * 60 * 1000; // 15 minutes

/** Unambiguous alphabet (no 0/O/1/I) for a short, type-able code. */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function makeCode(len = 8): string {
  let out = "";
  for (let i = 0; i < len; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

/**
 * Mint a short-lived link code for the signed-in user and return a t.me deep
 * link. The user taps it (or sends `/start <code>` to the bot) and the webhook
 * binds their Telegram chat to this account.
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const userId = await requireUser(req, res);
  if (!userId) return;

  const botUsername = process.env.TELEGRAM_BOT_USERNAME;
  if (!botUsername) {
    return res.status(500).json({ error: "Telegram bot is not configured" });
  }

  const code = makeCode();
  const expiresAt = new Date(Date.now() + CODE_TTL_MS);

  const account = await prisma.telegramAccount.upsert({
    where: { userId },
    create: { userId, linkCode: code, linkCodeExpiresAt: expiresAt },
    update: { linkCode: code, linkCodeExpiresAt: expiresAt },
  });

  return res.status(200).json({
    code,
    url: `https://t.me/${botUsername}?start=${code}`,
    expiresAt: expiresAt.toISOString(),
    linked: Boolean(account.linkedAt),
  });
}
