import { prisma } from "@/lib/prisma";
import { detect } from "@/lib/detect";
import type { NormalizedMessage } from "./normalize";

/**
 * Run detection on a normalized message and persist it (and its signals)
 * idempotently. Shared by backfill and incremental sync. Re-running on the same
 * message updates classification and replaces signals without duplicating rows.
 */
export async function persistNormalizedMessage(
  userId: string,
  emailAccountId: string,
  n: NormalizedMessage
) {
  const result = detect(n);

  // The message upsert is independently idempotent, so it runs on its own.
  const message = await prisma.message.upsert({
    where: { gmailId: n.gmailId },
    create: {
      userId,
      emailAccountId,
      gmailId: n.gmailId,
      threadId: n.threadId,
      fromName: n.fromName,
      fromEmail: n.fromEmail,
      fromDomain: n.fromDomain,
      toEmails: n.toEmails,
      subject: n.subject,
      snippet: n.snippet,
      bodyText: n.bodyText,
      internalDate: n.internalDate,
      gmailLabels: n.gmailLabels,
      isUnread: n.isUnread,
      category: result.category,
      importanceScore: result.importanceScore,
    },
    update: {
      gmailLabels: n.gmailLabels,
      isUnread: n.isUnread,
      category: result.category,
      importanceScore: result.importanceScore,
    },
  });

  // Replace this message's signals atomically. The batched ($transaction array)
  // form is sent as a single unit, so it is safe over Neon's PgBouncer
  // (transaction-pooling) endpoint — unlike the interactive callback form, whose
  // connection can be recycled between awaits ("Transaction not found").
  await prisma.$transaction([
    prisma.signal.deleteMany({ where: { messageId: message.id } }),
    ...(result.signals.length
      ? [
          prisma.signal.createMany({
            data: result.signals.map((s) => ({
              userId,
              messageId: message.id,
              type: s.type,
              title: s.title,
              reason: s.reason,
              dueDate: s.dueDate,
              amount: s.amount,
              currency: s.currency,
              confidence: s.confidence,
            })),
          }),
        ]
      : []),
  ]);
}
