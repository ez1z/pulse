import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import { runIncrementalSync } from "@/lib/sync/incremental";

/**
 * Scheduled incremental sync for all connected accounts. Guarded by CRON_SECRET.
 * Triggered by Vercel Cron (or an external pinger on free tiers). Vercel passes
 * the secret via the Authorization header; we also accept ?secret= for manual runs.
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

  // Find accounts that are idle / due for a refresh.
  const accounts = await prisma.emailAccount.findMany({
    where: { syncState: { in: ["IDLE", "INCREMENTAL"] } },
    select: { userId: true },
    take: 50,
  });

  const results: Record<string, unknown>[] = [];
  for (const { userId } of accounts) {
    try {
      const r = await runIncrementalSync(userId);
      results.push({ userId, ...r });
    } catch (e) {
      results.push({
        userId,
        error: e instanceof Error ? e.message : "sync failed",
      });
    }
  }

  return res.status(200).json({ ran: results.length, results });
}
