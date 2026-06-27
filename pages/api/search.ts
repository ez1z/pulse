import type { NextApiRequest, NextApiResponse } from "next";
import type { Category, Prisma } from "@prisma/client";
import { requireUser } from "@/lib/api";
import { prisma } from "@/lib/prisma";

/**
 * Free-tier keyword search across subject/snippet/sender. (Sprint 2 upgrades
 * this to Postgres full-text via a tsvector column; semantic search is a
 * premium add-on later.)
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const userId = await requireUser(req, res);
  if (!userId) return;

  const q = (req.query.q as string | undefined)?.trim() ?? "";
  const category = req.query.category as Category | undefined;

  if (!q && !category) {
    return res.status(200).json({ results: [] });
  }

  const where: Prisma.MessageWhereInput = { userId };
  if (category) where.category = category;
  if (q) {
    where.OR = [
      { subject: { contains: q, mode: "insensitive" } },
      { snippet: { contains: q, mode: "insensitive" } },
      { bodyText: { contains: q, mode: "insensitive" } },
      { fromName: { contains: q, mode: "insensitive" } },
      { fromEmail: { contains: q, mode: "insensitive" } },
    ];
  }

  const results = await prisma.message.findMany({
    where,
    orderBy: [{ internalDate: "desc" }],
    take: 40,
    select: {
      id: true,
      subject: true,
      snippet: true,
      fromName: true,
      fromEmail: true,
      category: true,
      importanceScore: true,
      internalDate: true,
      isUnread: true,
    },
  });

  return res.status(200).json({
    results: results.map((m) => ({
      ...m,
      internalDate: m.internalDate.toISOString(),
      topReason: null,
    })),
  });
}
