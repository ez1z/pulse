import {
  addDays,
  parse,
  isValid,
  nextDay,
  startOfDay,
  type Day,
} from "date-fns";

export interface FoundDate {
  date: Date;
  raw: string;
}

const MONTHS =
  "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";

const WEEKDAYS: Record<string, Day> = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3,
  thursday: 4, friday: 5, saturday: 6,
};

const MONTH_FORMATS = [
  "MMMM d yyyy", "MMM d yyyy", "MMMM d, yyyy", "MMM d, yyyy",
  "MMMM d", "MMM d", "d MMMM yyyy", "d MMM yyyy", "d MMMM", "d MMM",
];

/** Try a set of formats; return the first valid parse. */
function tryFormats(raw: string, formats: string[], ref: Date): Date | null {
  const cleaned = raw.replace(/(\d+)(st|nd|rd|th)/gi, "$1").trim();
  for (const fmt of formats) {
    const d = parse(cleaned, fmt, ref);
    if (isValid(d)) return d;
  }
  return null;
}

/**
 * Extract candidate dates from free text relative to a reference date
 * (typically the email's received date). Best-effort, conservative.
 */
export function extractDates(text: string, ref: Date): FoundDate[] {
  const found: FoundDate[] = [];
  const seen = new Set<number>();
  const push = (date: Date | null, raw: string) => {
    if (!date || !isValid(date)) return;
    const day = startOfDay(date).getTime();
    if (seen.has(day)) return;
    seen.add(day);
    found.push({ date, raw: raw.trim() });
  };

  const lower = text.toLowerCase();

  // Relative: today / tomorrow.
  if (/\btoday\b/.test(lower)) push(startOfDay(ref), "today");
  if (/\btomorrow\b/.test(lower)) push(startOfDay(addDays(ref, 1)), "tomorrow");

  // "in N days/weeks".
  for (const m of lower.matchAll(/\bin (\d{1,2}) (day|week)s?\b/g)) {
    const n = parseInt(m[1], 10) * (m[2] === "week" ? 7 : 1);
    push(startOfDay(addDays(ref, n)), m[0]);
  }

  // "next <weekday>" / "<weekday>".
  for (const m of lower.matchAll(/\b(?:next |this )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/g)) {
    push(startOfDay(nextDay(ref, WEEKDAYS[m[1]])), m[0]);
  }

  // Month-name dates, e.g. "January 15, 2026", "15 Jan".
  const monthRe = new RegExp(
    `\\b(?:${MONTHS}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTHS}(?:,?\\s+\\d{4})?)\\b`,
    "gi"
  );
  for (const m of text.matchAll(monthRe)) {
    push(tryFormats(m[0], MONTH_FORMATS, ref), m[0]);
  }

  // ISO: 2026-01-15.
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    push(tryFormats(m[0], ["yyyy-MM-dd"], ref), m[0]);
  }

  // Numeric slashes: 01/15/2026 or 1/15/26 (assume M/D/Y).
  for (const m of text.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/g)) {
    const fmts = m[3].length === 2 ? ["M/d/yy"] : ["M/d/yyyy"];
    push(tryFormats(m[0], fmts, ref), m[0]);
  }

  return found;
}

/**
 * The earliest future-or-today date among candidates (for "due" semantics).
 * Returns null when nothing is upcoming — we deliberately do NOT fall back to
 * the earliest date found, which used to pin signals to arbitrary past dates
 * (e.g. a dead webinar) and made stale items look due.
 */
export function earliestUpcoming(dates: FoundDate[], ref: Date): FoundDate | null {
  const refDay = startOfDay(ref).getTime();
  const upcoming = dates
    .filter((d) => startOfDay(d.date).getTime() >= refDay)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  return upcoming[0] ?? null;
}
