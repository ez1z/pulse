import { subDays, startOfDay } from "date-fns";
import type { Category, SignalType } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export interface DashboardSignal {
  id: string;
  type: SignalType;
  title: string;
  reason: string;
  dueDate: string | null;
  amount: number | null;
  currency: string | null;
  messageId: string;
  fromName: string | null;
  category: Category;
}

export interface DashboardMessage {
  id: string;
  subject: string | null;
  fromName: string | null;
  fromEmail: string | null;
  category: Category;
  importanceScore: number;
  internalDate: string;
  isUnread: boolean;
  topReason: string | null;
}

export interface DashboardData {
  upcoming: DashboardSignal[];
  attention: DashboardMessage[];
  categoryCounts: { category: Category; count: number }[];
  stats: { total: number; unread: number; signals: number };
}

const ATTENTION_THRESHOLD = 45;

export async function getDashboardData(userId: string): Promise<DashboardData> {
  const now = new Date();
  const overdueWindow = startOfDay(subDays(now, 14));
  const recentWindow = subDays(now, 30);

  const [signals, attention, grouped, total, unread, signalCount] =
    await Promise.all([
      // Upcoming + recently-overdue signals.
      prisma.signal.findMany({
        where: {
          userId,
          dismissed: false,
          dueDate: { gte: overdueWindow },
        },
        orderBy: { dueDate: "asc" },
        take: 20,
        include: {
          message: {
            select: { id: true, fromName: true, category: true, isArchived: true },
          },
        },
      }),
      // High-importance recent messages.
      prisma.message.findMany({
        where: {
          userId,
          isArchived: false,
          importanceScore: { gte: ATTENTION_THRESHOLD },
          internalDate: { gte: recentWindow },
        },
        orderBy: [{ importanceScore: "desc" }, { internalDate: "desc" }],
        take: 12,
        include: {
          signals: {
            orderBy: { confidence: "desc" },
            take: 1,
            select: { reason: true },
          },
        },
      }),
      prisma.message.groupBy({
        by: ["category"],
        where: { userId, internalDate: { gte: recentWindow } },
        _count: { _all: true },
      }),
      prisma.message.count({ where: { userId } }),
      prisma.message.count({ where: { userId, isUnread: true } }),
      prisma.signal.count({ where: { userId, dismissed: false } }),
    ]);

  return {
    upcoming: signals
      .filter((s) => !s.message.isArchived)
      .map((s) => ({
        id: s.id,
        type: s.type,
        title: s.title,
        reason: s.reason,
        dueDate: s.dueDate ? s.dueDate.toISOString() : null,
        amount: s.amount,
        currency: s.currency,
        messageId: s.messageId,
        fromName: s.message.fromName,
        category: s.message.category,
      })),
    attention: attention.map((m) => ({
      id: m.id,
      subject: m.subject,
      fromName: m.fromName,
      fromEmail: m.fromEmail,
      category: m.category,
      importanceScore: m.importanceScore,
      internalDate: m.internalDate.toISOString(),
      isUnread: m.isUnread,
      topReason: m.signals[0]?.reason ?? null,
    })),
    categoryCounts: grouped
      .map((g) => ({ category: g.category, count: g._count._all }))
      .sort((a, b) => b.count - a.count),
    stats: { total, unread, signals: signalCount },
  };
}
