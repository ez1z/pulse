// Builds the text bodies the bot sends back. Reuses the same data shapes as the
// web dashboard so the bot stays in lockstep with what the app shows, and keeps
// to the "always say why it matters" principle via `reason` strings.

import type { Category, SignalType } from "@prisma/client";
import { dueLabel, receivedLabel, formatAmount } from "@/lib/utils/format";
import type { DashboardData } from "@/lib/dashboard";
import { escapeHtml } from "./client";

// Server-side label/emoji maps. We deliberately avoid importing lib/categories,
// which pulls lucide-react (a client/icon dependency) into the API bundle.
const CATEGORY_LABEL: Record<Category, string> = {
  EDUCATION: "Education",
  WORK: "Work",
  FINANCE: "Finance",
  SHOPPING: "Shopping",
  TRAVEL: "Travel",
  HEALTH: "Health",
  PERSONAL: "Personal",
  RECEIPTS: "Receipts",
  PROMOTIONS: "Promotions",
  OTHER: "Other",
};

const SIGNAL_EMOJI: Record<SignalType, string> = {
  DEADLINE: "⏳",
  PAYMENT: "💳",
  INTERVIEW: "💼",
  EXAM: "🎓",
  VISA: "🛂",
  EVENT: "📅",
  APPOINTMENT: "📌",
};

/**
 * Help text, tailored to whether this chat is already linked to a Pulse
 * account. Unlinked users get the "what is this / how to connect" walkthrough;
 * linked users get the command reference.
 */
export function renderHelp(linked: boolean, appUrl: string): string {
  const url = appUrl.replace(/\/$/, "");
  const commands = [
    "/today — your at-a-glance brief: deadlines, payments, and the emails that need you",
    "/reminders — upcoming deadlines &amp; payments, soonest first",
    "/signals — every open item Pulse detected, each with the reason it matters",
    "/search &lt;query&gt; — search your mail, e.g. <code>/search invoice</code>",
    "/digest — turn the daily morning brief on or off",
    "/stop — unlink this chat (your inbox data stays in Pulse)",
    "/help — show this message",
  ];

  if (linked) {
    return [
      "<b>Pulse</b> — what matters in your inbox, now on Telegram.",
      "",
      "You're connected. ✅ Here's what you can do:",
      "",
      ...commands,
      "",
      `Open the app: ${url}`,
    ].join("\n");
  }

  return [
    "<b>Pulse</b> — your inbox's attention manager.",
    "",
    "Pulse reads your Gmail (read-only) and surfaces what actually matters —",
    "deadlines, payments, interviews, exams, visas and events — always telling",
    "you the reason it flagged something.",
    "",
    "<b>This chat isn't linked to a Pulse account yet.</b> To connect:",
    `1. Open Pulse and sign in: ${url}`,
    "2. Go to <b>Settings → Telegram</b>",
    "3. Tap <b>Connect Telegram</b> and open the link it gives you",
    "",
    "Once linked you can use:",
    "/today · /reminders · /signals · /search · /digest",
    "",
    "/help — show this message",
  ].join("\n");
}

function line(text: string): string {
  return escapeHtml(text);
}

/** Daily brief / response to /today. */
export function renderToday(data: DashboardData, name?: string | null): string {
  const now = new Date();
  const parts: string[] = [];
  const greeting = name ? `Good morning, ${line(name)}.` : "Here's your brief.";
  parts.push(`<b>${greeting}</b>`);

  const { upcoming, attention, stats } = data;
  parts.push(
    line(
      `${stats.unread} unread · ${stats.signals} open signal${
        stats.signals === 1 ? "" : "s"
      }`
    )
  );

  if (upcoming.length) {
    parts.push("");
    parts.push("<b>Coming up</b>");
    for (const s of upcoming.slice(0, 6)) {
      const emoji = SIGNAL_EMOJI[s.type];
      const when = s.dueDate ? dueLabel(new Date(s.dueDate), now) : "";
      const amount =
        s.amount != null ? ` · ${formatAmount(s.amount, s.currency)}` : "";
      const head = `${emoji} <b>${line(s.title)}</b>${
        when ? ` — ${line(when)}` : ""
      }${amount}`;
      parts.push(head);
      parts.push(`<i>${line(s.reason)}</i>`);
    }
  }

  if (attention.length) {
    parts.push("");
    parts.push("<b>Needs attention</b>");
    for (const m of attention.slice(0, 5)) {
      const from = m.fromName ?? m.fromEmail ?? "Unknown";
      const subj = m.subject ?? "(no subject)";
      parts.push(`• <b>${line(subj)}</b> — ${line(from)}`);
      if (m.topReason) parts.push(`  <i>${line(m.topReason)}</i>`);
    }
  }

  if (!upcoming.length && !attention.length) {
    parts.push("");
    parts.push("Nothing urgent. You're all caught up. 🌤️");
  }

  return parts.join("\n");
}

/** Response to /reminders — upcoming signals with a due date. */
export function renderReminders(data: DashboardData): string {
  const now = new Date();
  const dated = data.upcoming.filter((s) => s.dueDate);
  if (!dated.length) return "No upcoming deadlines or payments. 🎉";

  const parts = ["<b>Upcoming</b>"];
  for (const s of dated.slice(0, 12)) {
    const emoji = SIGNAL_EMOJI[s.type];
    const when = dueLabel(new Date(s.dueDate!), now);
    const amount =
      s.amount != null ? ` · ${formatAmount(s.amount, s.currency)}` : "";
    parts.push(`${emoji} <b>${line(when)}</b> — ${line(s.title)}${amount}`);
    parts.push(`<i>${line(s.reason)}</i>`);
  }
  return parts.join("\n");
}

/** Response to /signals — every open signal regardless of date. */
export function renderSignals(
  signals: {
    type: SignalType;
    title: string;
    reason: string;
    dueDate: Date | null;
    amount: number | null;
    currency: string | null;
  }[]
): string {
  if (!signals.length) return "No open signals right now.";
  const now = new Date();
  const parts = [`<b>${signals.length} open signal${signals.length === 1 ? "" : "s"}</b>`];
  for (const s of signals.slice(0, 15)) {
    const emoji = SIGNAL_EMOJI[s.type];
    const when = s.dueDate ? ` — ${line(dueLabel(s.dueDate, now))}` : "";
    const amount =
      s.amount != null ? ` · ${formatAmount(s.amount, s.currency)}` : "";
    parts.push(`${emoji} <b>${line(s.title)}</b>${when}${amount}`);
    parts.push(`<i>${line(s.reason)}</i>`);
  }
  return parts.join("\n");
}

/** Response to /search. */
export function renderSearch(
  query: string,
  results: {
    subject: string | null;
    fromName: string | null;
    fromEmail: string | null;
    category: Category;
    internalDate: Date;
  }[]
): string {
  if (!results.length) return `No matches for “${line(query)}”.`;
  const parts = [`<b>Results for “${line(query)}”</b>`];
  for (const m of results.slice(0, 10)) {
    const from = m.fromName ?? m.fromEmail ?? "Unknown";
    const subj = m.subject ?? "(no subject)";
    const cat = CATEGORY_LABEL[m.category];
    const when = receivedLabel(m.internalDate);
    parts.push(`• <b>${line(subj)}</b>`);
    parts.push(`  ${line(from)} · ${line(cat)} · ${line(when)}`);
  }
  return parts.join("\n");
}
