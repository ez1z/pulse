import type { NextApiRequest, NextApiResponse } from "next";
import { requireUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";

/** Current Telegram connection state for the signed-in user (used for polling). */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const userId = await requireUser(req, res);
  if (!userId) return;

  const account = await prisma.telegramAccount.findUnique({
    where: { userId },
    select: { linkedAt: true, username: true, dailyDigest: true },
  });

  return res.status(200).json({
    linked: Boolean(account?.linkedAt),
    username: account?.username ?? null,
    dailyDigest: account?.dailyDigest ?? true,
  });
}
