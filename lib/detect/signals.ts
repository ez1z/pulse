import type { SignalType } from "@prisma/client";
import type { DetectedSignal, DetectInput } from "./types";
import { earliestUpcoming, extractDates } from "./dates";

/**
 * Extract attention-worthy signals from a message. Each signal carries a
 * `reason` string for UI transparency. Rules are ordered by specificity; a
 * single message can produce multiple signals of different types.
 */

interface SignalRule {
  type: SignalType;
  keywords: RegExp;
  label: string;
  /** Whether a date is required for this signal to fire. */
  needsDate: boolean;
  /** Whether to attempt money extraction. */
  wantsAmount?: boolean;
}

const RULES: SignalRule[] = [
  {
    type: "INTERVIEW",
    keywords: /\b(interview|phone screen|hiring manager|schedule a call|technical screen)\b/i,
    label: "Interview",
    needsDate: false,
  },
  {
    type: "EXAM",
    keywords: /\b(exam|final exam|midterm|test date|quiz|assessment)\b/i,
    label: "Exam",
    needsDate: false,
  },
  {
    type: "VISA",
    keywords: /\b(visa|immigration|uscis|residence permit|biometrics|appointment confirmation|consulate|embassy)\b/i,
    label: "Visa / Immigration",
    needsDate: false,
  },
  {
    type: "PAYMENT",
    keywords: /\b(payment due|amount due|invoice|bill|balance due|pay(?:ment)? by|autopay|overdue|minimum payment)\b/i,
    label: "Payment",
    needsDate: false,
    wantsAmount: true,
  },
  {
    type: "APPOINTMENT",
    keywords: /\b(appointment|booking confirmed|reservation|your booking|scheduled for)\b/i,
    label: "Appointment",
    needsDate: false,
  },
  {
    type: "DEADLINE",
    keywords: /\b(deadline|due date|due on|due by|last day|closes on|submit by|expires?(?: on)?|apply by|respond by)\b/i,
    label: "Deadline",
    needsDate: true,
  },
  {
    type: "EVENT",
    keywords: /\b(invitation|you'?re invited|rsvp|event|webinar|meeting|conference|save the date)\b/i,
    label: "Event",
    needsDate: true,
  },
];

const CURRENCY: Record<string, string> = {
  "$": "USD", "€": "EUR", "£": "GBP", "₹": "INR", "¥": "JPY",
};

function extractAmount(text: string): { amount: number; currency: string } | null {
  const m = text.match(/([$€£₹¥])\s?(\d{1,3}(?:[,\s]\d{3})*(?:\.\d{2})?)/);
  if (!m) return null;
  const amount = parseFloat(m[2].replace(/[,\s]/g, ""));
  if (!isFinite(amount)) return null;
  return { amount, currency: CURRENCY[m[1]] ?? "USD" };
}

function fmtDate(d: Date): string {
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function extractSignals(m: DetectInput): DetectedSignal[] {
  const text = `${m.subject}\n${m.snippet}\n${m.bodyText}`;
  const dates = extractDates(text, m.internalDate);
  const upcoming = earliestUpcoming(dates, m.internalDate);
  const out: DetectedSignal[] = [];
  const firedTypes = new Set<SignalType>();

  for (const rule of RULES) {
    const match = rule.keywords.exec(text);
    if (!match) continue;
    if (firedTypes.has(rule.type)) continue;
    if (rule.needsDate && !upcoming) continue;
    firedTypes.add(rule.type);

    const money = rule.wantsAmount ? extractAmount(text) : null;
    const subject = m.subject?.trim() || "(no subject)";

    const reasonParts: string[] = [
      `Mentions "${match[0].toLowerCase()}"`,
    ];
    if (upcoming) reasonParts.push(`date ${fmtDate(upcoming.date)}`);
    if (money) reasonParts.push(`${money.currency} ${money.amount.toFixed(2)}`);

    out.push({
      type: rule.type,
      title: subject,
      reason: reasonParts.join(" · "),
      dueDate: upcoming?.date,
      amount: money?.amount,
      currency: money?.currency,
      confidence: computeConfidence(rule, !!upcoming, !!money),
    });
  }

  return out;
}

function computeConfidence(
  rule: SignalRule,
  hasDate: boolean,
  hasAmount: boolean
): number {
  let c = 55;
  if (hasDate) c += 25;
  if (rule.wantsAmount && hasAmount) c += 15;
  return Math.min(c, 95);
}
