import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import { getDashboardData } from "@/lib/dashboard";
import { sendMessage } from "@/lib/telegram/client";
import { renderToday } from "@/lib/telegram/render";

/**
 * Daily "what matters today" brief, pushed to every linked Telegram chat that
 * has the digest enabled. Guarded by CRON_SECRET, same as /api/cron/sync, and
 * meant to run a little after the morning sync so the data is fresh.
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.authorization;
  const provided =
    (auth?.startsWith("Bearer ") ? auth.slice(7) : undefined) ??
    (req.query.secret as string | undefined);

  if (!secret || provided !== secret) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const accounts = await prisma.telegramAccount.findMany({
    where: { dailyDigest: true, chatId: { not: null }, linkedAt: { not: null } },
    select: { chatId: true, userId: true, user: { select: { name: true } } },
  });

  let sent = 0;
  const errors: { userId: string; error: string }[] = [];
  for (const acct of accounts) {
    try {
      const data = await getDashboardData(acct.userId);
      // Skip silent mornings — don't ping people when there's nothing to say.
      if (!data.upcoming.length && !data.attention.length) continue;
      await sendMessage(acct.chatId!, renderToday(data, acct.user.name));
      sent++;
    } catch (e) {
      errors.push({
        userId: acct.userId,
        error: e instanceof Error ? e.message : "send failed",
      });
    }
  }

  return res.status(200).json({ candidates: accounts.length, sent, errors });
}
