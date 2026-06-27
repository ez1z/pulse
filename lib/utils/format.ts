import {
  differenceInCalendarDays,
  format,
  isThisYear,
  isToday,
  isTomorrow,
  isYesterday,
} from "date-fns";

/** Compact, human label for a due date relative to now. */
export function dueLabel(date: Date, now: Date = new Date()): string {
  if (isToday(date)) return "Today";
  if (isTomorrow(date)) return "Tomorrow";
  if (isYesterday(date)) return "Yesterday";
  const days = differenceInCalendarDays(date, now);
  if (days < 0) return `${Math.abs(days)}d overdue`;
  if (days <= 7) return `In ${days}d`;
  return format(date, isThisYear(date) ? "MMM d" : "MMM d, yyyy");
}

/** Urgency tone for a due date, for color coding. */
export function dueTone(
  date: Date,
  now: Date = new Date()
): "danger" | "warning" | "neutral" {
  const days = differenceInCalendarDays(date, now);
  if (days < 0) return "danger";
  if (days <= 3) return "warning";
  return "neutral";
}

/** Short received-date label for message rows. */
export function receivedLabel(date: Date): string {
  if (isToday(date)) return format(date, "h:mm a");
  if (isYesterday(date)) return "Yesterday";
  return format(date, isThisYear(date) ? "MMM d" : "MMM d, yyyy");
}

export function formatAmount(amount: number, currency?: string | null): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency ?? ""} ${amount.toFixed(2)}`.trim();
  }
}
