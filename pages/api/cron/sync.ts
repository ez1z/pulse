import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import { runIncrementalSync } from "@/lib/sync/incremental";
import { runBackfillChunk } from "@/lib/sync/backfill";

/**
 * Scheduled sync for all connected accounts. Guarded by CRON_SECRET.
 * Triggered by Vercel Cron (or an external pinger on free tiers). Vercel passes
 * the secret via the Authorization header; we also accept ?secret= for manual runs.
 *
 * Accounts still BACKFILLING are advanced here too, so the initial import
 * genuinely completes in the background instead of only while the dashboard tab
 * is open. We loop chunks per account up to a bounded budget to stay within the
 * serverless execution limit.
 */

/** Max backfill chunks to run per account per cron invocation. */
const MAX_BACKFILL_CHUNKS = 40;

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

  // Find accounts that are idle / due for a refresh, or mid-backfill.
  const accounts = await prisma.emailAccount.findMany({
    where: { syncState: { in: ["IDLE", "INCREMENTAL", "BACKFILLING"] } },
    select: { userId: true, syncState: true },
    take: 50,
  });

  const results: Record<string, unknown>[] = [];
  for (const { userId, syncState } of accounts) {
    try {
      if (syncState === "BACKFILLING") {
        let processed = 0;
        let chunks = 0;
        let done = false;
        for (; chunks < MAX_BACKFILL_CHUNKS; chunks++) {
          const p = await runBackfillChunk(userId);
          processed += p.processed;
          if (p.done) {
            done = true;
            break;
          }
        }
        // If the backfill just finished, immediately catch up any changes
        // (reads/labels) that happened during the import.
        if (done) await runIncrementalSync(userId);
        results.push({ userId, mode: "backfill", processed, done });
      } else {
        const r = await runIncrementalSync(userId);
        results.push({ userId, mode: "incremental", ...r });
      }
    } catch (e) {
      results.push({
        userId,
        error: e instanceof Error ? e.message : "sync failed",
      });
    }
  }

  return res.status(200).json({ ran: results.length, results });
}
