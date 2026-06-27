import { prisma } from "@/lib/prisma";
import { getGmailForUser } from "@/lib/google";
import { normalizeMessage } from "./normalize";
import { persistNormalizedMessage } from "./persist";

export interface IncrementalResult {
  emailAddress: string;
  added: number;
  needsBackfill: boolean;
}

/**
 * Incremental sync via the Gmail History API. Pulls messages added since the
 * stored historyId. If the cursor is too old (Gmail returns 404), signals that
 * a fresh backfill is required.
 */
export async function runIncrementalSync(
  userId: string
): Promise<IncrementalResult> {
  const account = await prisma.emailAccount.findFirst({ where: { userId } });
  if (!account) throw new Error("No connected email account");
  if (!account.historyId) {
    return { emailAddress: account.emailAddress, added: 0, needsBackfill: true };
  }

  const gmail = await getGmailForUser(userId);

  const addedIds = new Set<string>();
  let pageToken: string | undefined;
  let latestHistoryId = account.historyId;

  try {
    do {
      const resp = await gmail.users.history.list({
        userId: "me",
        startHistoryId: account.historyId,
        historyTypes: ["messageAdded"],
        pageToken,
      });

      for (const h of resp.data.history ?? []) {
        for (const m of h.messagesAdded ?? []) {
          if (m.message?.id) addedIds.add(m.message.id);
        }
      }
      if (resp.data.historyId) latestHistoryId = resp.data.historyId;
      pageToken = resp.data.nextPageToken ?? undefined;
    } while (pageToken);
  } catch (err: unknown) {
    // 404 => startHistoryId expired; caller should re-backfill.
    const status = (err as { code?: number; status?: number })?.code ??
      (err as { status?: number })?.status;
    if (status === 404) {
      await prisma.emailAccount.update({
        where: { id: account.id },
        data: { syncState: "IDLE", historyId: null, backfillCursor: null },
      });
      return { emailAddress: account.emailAddress, added: 0, needsBackfill: true };
    }
    throw err;
  }

  let added = 0;
  for (const id of addedIds) {
    const full = await gmail.users.messages.get({ userId: "me", id, format: "full" });
    const n = normalizeMessage(full.data);
    await persistNormalizedMessage(userId, account.id, n);
    added++;
  }

  await prisma.emailAccount.update({
    where: { id: account.id },
    data: {
      historyId: latestHistoryId,
      lastSyncedAt: new Date(),
      syncState: "IDLE",
      syncError: null,
    },
  });

  return { emailAddress: account.emailAddress, added, needsBackfill: false };
}
