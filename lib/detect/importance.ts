import type { Category } from "@prisma/client";
import type { DetectedSignal, DetectInput } from "./types";
import { differenceInCalendarDays } from "date-fns";

/**
 * Compute an importance score (0-100) plus the reasons behind it. Heuristic and
 * transparent: category weight + signal urgency + sender/recency nudges.
 */

const CATEGORY_WEIGHT: Record<Category, number> = {
  FINANCE: 28,
  EDUCATION: 24,
  WORK: 22,
  HEALTH: 24,
  TRAVEL: 18,
  PERSONAL: 16,
  RECEIPTS: 8,
  SHOPPING: 6,
  PROMOTIONS: 0,
  OTHER: 6,
};

const SIGNAL_BASE: Record<string, number> = {
  PAYMENT: 26,
  DEADLINE: 26,
  INTERVIEW: 28,
  EXAM: 24,
  VISA: 28,
  APPOINTMENT: 20,
  EVENT: 16,
};

export function scoreImportance(
  m: DetectInput,
  category: Category,
  signals: DetectedSignal[],
  now: Date = new Date()
): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = CATEGORY_WEIGHT[category] ?? 6;
  if (CATEGORY_WEIGHT[category] >= 22) {
    reasons.push(`${titleCase(category)} email`);
  }

  // Signals contribute, with extra weight when a due date is near.
  let bestSignalBoost = 0;
  for (const s of signals) {
    let boost = SIGNAL_BASE[s.type] ?? 12;
    if (s.dueDate) {
      const days = differenceInCalendarDays(s.dueDate, now);
      if (days <= 0) {
        boost += 18;
        reasons.push(`${titleCase(s.type)} due now / overdue`);
      } else if (days <= 3) {
        boost += 14;
        reasons.push(`${titleCase(s.type)} due in ${days}d`);
      } else if (days <= 7) {
        boost += 8;
        reasons.push(`${titleCase(s.type)} due this week`);
      } else {
        reasons.push(`Upcoming ${s.type.toLowerCase()}`);
      }
    } else {
      reasons.push(`Detected ${s.type.toLowerCase()}`);
    }
    bestSignalBoost = Math.max(bestSignalBoost, boost);
  }
  score += bestSignalBoost;

  // Recency nudge (last 48h).
  if (differenceInCalendarDays(now, m.internalDate) <= 2) {
    score += 6;
  }

  // Promotions are explicitly suppressed.
  if (category === "PROMOTIONS") {
    score = Math.min(score, 15);
  }

  // Unread automated noise stays low; direct-to-me mail gets a small nudge.
  const isNoReply = /no[-_.]?reply|do[-_.]?not[-_.]?reply/i.test(m.fromEmail);
  if (isNoReply) score -= 4;

  // Mail the user sent or drafted themselves isn't an inbox to-do. Gmail tags
  // these with SENT/DRAFT; damp them so they don't surface as "attention".
  if (m.gmailLabels.includes("SENT") || m.gmailLabels.includes("DRAFT")) {
    score -= 25;
  }

  return { score: clamp(score), reasons: dedupe(reasons) };
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
const dedupe = (arr: string[]) => Array.from(new Set(arr));
const titleCase = (s: string) =>
  s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
