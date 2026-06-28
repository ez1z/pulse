import { prisma } from "@/lib/prisma";
import { getGmailForUser } from "@/lib/google";
import { normalizeMessage } from "./normalize";
import { persistNormalizedMessage } from "./persist";

export interface IncrementalResult {
  emailAddress: string;
  added: number;
  updated: number;
  deleted: number;
  needsBackfill: boolean;
}

/**
 * Incremental sync via the Gmail History API. Pulls messages added since the
 * stored historyId, and — crucially — also applies label changes (e.g. an email
 * being read clears UNREAD) and deletions so local state stays in sync with
 * Gmail. If the cursor is too old (Gmail returns 404), signals that a fresh
 * backfill is required.
 */
export async function runIncrementalSync(
  userId: string
): Promise<IncrementalResult> {
  const account = await prisma.emailAccount.findFirst({ where: { userId } });
  if (!account) throw new Error("No connected email account");
  if (!account.historyId) {
    return {
      emailAddress: account.emailAddress,
      added: 0,
      updated: 0,
      deleted: 0,
      needsBackfill: true,
    };
  }

  const gmail = await getGmailForUser(userId);

  // Messages that need to be (re)fetched and persisted: newly added, or whose
  // labels changed (read/unread, archive, etc.). We dedupe across history types.
  const changedIds = new Set<string>();
  // Messages removed from the mailbox; deleted locally.
  const deletedIds = new Set<string>();
  let pageToken: string | undefined;
  let latestHistoryId = account.historyId;

  try {
    do {
      const resp = await gmail.users.history.list({
        userId: "me",
        startHistoryId: account.historyId,
        // No historyTypes filter: we want messageAdded *and* label changes
        // (labelAdded/labelRemoved) and messageDeleted.
        pageToken,
      });

      for (const h of resp.data.history ?? []) {
        for (const m of h.messagesAdded ?? []) {
          if (m.message?.id) changedIds.add(m.message.id);
        }
        for (const m of h.labelsAdded ?? []) {
          if (m.message?.id) changedIds.add(m.message.id);
        }
        for (const m of h.labelsRemoved ?? []) {
          if (m.message?.id) changedIds.add(m.message.id);
        }
        for (const m of h.messagesDeleted ?? []) {
          if (m.message?.id) {
            deletedIds.add(m.message.id);
            changedIds.delete(m.message.id);
          }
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
      return {
        emailAddress: account.emailAddress,
        added: 0,
        updated: 0,
        deleted: 0,
        needsBackfill: true,
      };
    }
    throw err;
  }

  let added = 0;
  let updated = 0;
  for (const id of changedIds) {
    // Distinguish a brand-new message from a label-only change for reporting.
    const existing = await prisma.message.findUnique({
      where: { gmailId: id },
      select: { id: true },
    });
    try {
      const full = await gmail.users.messages.get({
        userId: "me",
        id,
        format: "full",
      });
      const n = normalizeMessage(full.data);
      await persistNormalizedMessage(userId, account.id, n);
      if (existing) updated++;
      else added++;
    } catch (err: unknown) {
      // The message may have been deleted between the history scan and the
      // fetch; skip 404s rather than failing the whole sync.
      const status = (err as { code?: number; status?: number })?.code ??
        (err as { status?: number })?.status;
      if (status !== 404) throw err;
    }
  }

  let deleted = 0;
  if (deletedIds.size) {
    const result = await prisma.message.deleteMany({
      where: { userId, gmailId: { in: Array.from(deletedIds) } },
    });
    deleted = result.count;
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

  return {
    emailAddress: account.emailAddress,
    added,
    updated,
    deleted,
    needsBackfill: false,
  };
}
