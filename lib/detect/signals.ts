import type { SignalType } from "@prisma/client";
import type { DetectedSignal, DetectInput } from "./types";
import { earliestUpcoming, extractDates } from "./dates";
import { differenceInCalendarDays } from "date-fns";

/**
 * How many days a due date may sit in the past (relative to *now*, not the
 * email's own date) before we consider it stale and ignore it. Matches the
 * dashboard's "recently overdue" window.
 */
const STALE_GRACE_DAYS = 14;

/**
 * Priority for collapsing a message to a single signal. A visa email that
 * mentions a payment and a deadline is one thing, not three — we keep only the
 * most meaningful type instead of spamming overlapping rows.
 */
const TYPE_PRIORITY: Record<SignalType, number> = {
  VISA: 7,
  INTERVIEW: 6,
  PAYMENT: 5,
  EXAM: 4,
  APPOINTMENT: 3,
  DEADLINE: 2,
  EVENT: 1,
};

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
    // "schedule a call" removed: it's a generic marketing CTA, not a real interview.
    keywords: /\b(interview|phone screen|hiring manager|technical screen)\b/i,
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
    // Generic "event"/"meeting" dropped: they fire on every calendar ping.
    keywords: /\b(invitation|you'?re invited|rsvp|webinar|conference|save the date)\b/i,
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

export function extractSignals(
  m: DetectInput,
  now: Date = new Date()
): DetectedSignal[] {
  const text = `${m.subject}\n${m.snippet}\n${m.bodyText}`;
  const dates = extractDates(text, m.internalDate);
  const candidate = earliestUpcoming(dates, m.internalDate);

  // A date is only useful if it isn't far in the *real-world* past. Relative
  // parsing is anchored to the email's own date, so an old backfilled email can
  // surface a date that was "upcoming" then but is long gone now.
  const upcoming =
    candidate &&
    differenceInCalendarDays(now, candidate.date) <= STALE_GRACE_DAYS
      ? candidate
      : null;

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

  // Collapse to the single strongest signal so one email doesn't spawn several
  // overlapping rows (e.g. VISA + DEADLINE + APPOINTMENT for one visa notice).
  if (out.length <= 1) return out;
  const best = out.reduce((a, b) => {
    const pa = TYPE_PRIORITY[a.type];
    const pb = TYPE_PRIORITY[b.type];
    if (pb !== pa) return pb > pa ? b : a;
    return b.confidence > a.confidence ? b : a;
  });
  return [best];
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
