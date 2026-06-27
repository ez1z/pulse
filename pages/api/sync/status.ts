import type { NextApiRequest, NextApiResponse } from "next";
import { requireUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const userId = await requireUser(req, res);
  if (!userId) return;

  const [account, messageCount] = await Promise.all([
    prisma.emailAccount.findFirst({ where: { userId } }),
    prisma.message.count({ where: { userId } }),
  ]);

  return res.status(200).json({
    connected: !!account,
    syncState: account?.syncState ?? "IDLE",
    backfilledAt: account?.backfilledAt ?? null,
    lastSyncedAt: account?.lastSyncedAt ?? null,
    emailAddress: account?.emailAddress ?? null,
    messageCount,
  });
}
