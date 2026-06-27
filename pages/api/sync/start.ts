import type { NextApiRequest, NextApiResponse } from "next";
import { requireUser } from "@/lib/api";
import { runBackfillChunk } from "@/lib/sync/backfill";

/**
 * Runs one resumable chunk of the Gmail backfill. The client polls this until
 * `done` is true. Kept chunked to fit serverless execution limits.
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const userId = await requireUser(req, res);
  if (!userId) return;

  try {
    const progress = await runBackfillChunk(userId);
    return res.status(200).json(progress);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sync failed";
    return res.status(500).json({ error: message });
  }
}
