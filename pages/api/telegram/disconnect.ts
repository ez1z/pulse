import type { NextApiRequest, NextApiResponse } from "next";
import { requireUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";

/** Unlink the signed-in user's Telegram chat from the web app. */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const userId = await requireUser(req, res);
  if (!userId) return;

  await prisma.telegramAccount.updateMany({
    where: { userId },
    data: { chatId: null, linkedAt: null, linkCode: null, linkCodeExpiresAt: null },
  });

  return res.status(200).json({ ok: true });
}
