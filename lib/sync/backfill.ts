import type { gmail_v1 } from "googleapis";
import { prisma } from "@/lib/prisma";
import { getGmailForUser } from "@/lib/google";
import { normalizeMessage } from "./normalize";
import { persistNormalizedMessage } from "./persist";

const BACKFILL_MONTHS = parseInt(process.env.BACKFILL_MONTHS ?? "6", 10);
/** Messages processed per invocation, to stay within serverless time limits. */
const PAGE_SIZE = 25;
/**
 * How many messages to fetch + persist concurrently. Each message costs a few
 * DB round-trips; on a high-latency connection (e.g. a distant Neon region)
 * running them serially makes a chunk take minutes. Overlapping the waits cuts
 * that dramatically, while the cap avoids exhausting the connection pool or
 * tripping Gmail per-user rate limits.
 */
const CONCURRENCY = 8;

/** Run `fn` over `items` with at most `limit` promises in flight at once. */
async function mapLimit<T>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<void>
): Promise<void> {
  let cursor = 0;
  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (cursor < items.length) {
        const item = items[cursor++];
        await fn(item);
      }
    }
  );
  await Promise.all(workers);
}

export interface BackfillProgress {
  emailAddress: string;
  processed: number;
  done: boolean;
  syncState: string;
}

/**
 * Ensure the user has an EmailAccount row, creating it from the Gmail profile.
 * Returns the account.
 */
async function ensureEmailAccount(userId: string, gmail: gmail_v1.Gmail) {
  const profile = await gmail.users.getProfile({ userId: "me" });
  const emailAddress = profile.data.emailAddress!;

  return prisma.emailAccount.upsert({
    where: { userId_emailAddress: { userId, emailAddress } },
    create: { userId, emailAddress, syncState: "BACKFILLING" },
    update: {},
  });
}

/**
 * Run one chunk of the backfill. Resumable via EmailAccount.backfillCursor.
 * Designed to be called repeatedly (e.g. from a polling client) until `done`.
 */
export async function runBackfillChunk(userId: string): Promise<BackfillProgress> {
  const gmail = await getGmailForUser(userId);
  const account = await ensureEmailAccount(userId, gmail);

  const list = await gmail.users.messages.list({
    userId: "me",
    q: `newer_than:${BACKFILL_MONTHS}m -in:chats`,
    maxResults: PAGE_SIZE,
    pageToken: account.backfillCursor ?? undefined,
  });

  const ids = (list.data.messages ?? []).map((m) => m.id!).filter(Boolean);

  // Fetch + persist with bounded concurrency so the per-message latency
  // overlaps instead of accumulating.
  await mapLimit(ids, CONCURRENCY, async (id) => {
    const full = await gmail.users.messages.get({
      userId: "me",
      id,
      format: "full",
    });
    const normalized = normalizeMessage(full.data);
    await persistNormalizedMessage(userId, account.id, normalized);
  });

  const nextCursor = list.data.nextPageToken ?? null;
  const done = !nextCursor;

  // On completion, capture the current historyId as the incremental baseline.
  let historyId = account.historyId;
  if (done) {
    const profile = await gmail.users.getProfile({ userId: "me" });
    historyId = profile.data.historyId ?? historyId;
  }

  await prisma.emailAccount.update({
    where: { id: account.id },
    data: {
      backfillCursor: nextCursor,
      syncState: done ? "IDLE" : "BACKFILLING",
      backfilledAt: done ? new Date() : account.backfilledAt,
      lastSyncedAt: new Date(),
      historyId,
      syncError: null,
    },
  });

  return {
    emailAddress: account.emailAddress,
    processed: ids.length,
    done,
    syncState: done ? "IDLE" : "BACKFILLING",
  };
}
