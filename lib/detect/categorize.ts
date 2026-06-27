import type { Category } from "@prisma/client";
import type { CategoryResult, DetectInput } from "./types";

/**
 * Rule-based categorization. Transparent and free (no AI). Each match records a
 * reason so the UI can explain the decision. Order matters: stronger/more
 * specific signals are checked first.
 */

type Rule = {
  category: Category;
  reason: string;
  test: (m: DetectInput, text: string) => boolean;
};

const has = (text: string, words: string[]) =>
  words.some((w) => text.includes(w));

const domainEndsWith = (domain: string, suffixes: string[]) =>
  suffixes.some((s) => domain === s || domain.endsWith(s));

const domainIncludes = (domain: string, parts: string[]) =>
  parts.some((p) => domain.includes(p));

// Curated, extensible hint lists. Intentionally conservative to avoid
// mislabeling; OTHER is a fine default.
const FINANCE_DOMAINS = [
  "paypal.com", "stripe.com", "wise.com", "revolut.com", "chase.com",
  "bankofamerica.com", "wellsfargo.com", "americanexpress.com", "capitalone.com",
  "intuit.com", "coinbase.com",
];
const SHOPPING_DOMAINS = [
  "amazon.com", "ebay.com", "etsy.com", "aliexpress.com", "walmart.com",
  "shopify.com", "bestbuy.com", "target.com",
];
const TRAVEL_DOMAINS = [
  "booking.com", "airbnb.com", "expedia.com", "hotels.com", "ryanair.com",
  "united.com", "delta.com", "lufthansa.com", "skyscanner.net", "kayak.com",
  "uber.com", "lyft.com",
];
const HEALTH_DOMAINS = [
  "zocdoc.com", "mychart.com", "cvs.com", "walgreens.com",
];

const RULES: Rule[] = [
  // --- Promotions (check early; these are the noise we filter) ---
  {
    category: "PROMOTIONS",
    reason: "Marked as Promotions/Updates in Gmail",
    test: (m) =>
      m.gmailLabels.includes("CATEGORY_PROMOTIONS") ||
      m.gmailLabels.includes("CATEGORY_UPDATES"),
  },
  {
    category: "PROMOTIONS",
    reason: "Newsletter / marketing language",
    test: (_m, t) =>
      has(t, ["unsubscribe", "% off", "sale ends", "limited time", "newsletter", "deal of the"]),
  },

  // --- Education ---
  {
    category: "EDUCATION",
    reason: "From an academic (.edu / .ac) domain",
    test: (m) => domainEndsWith(m.fromDomain, [".edu"]) || m.fromDomain.includes(".ac."),
  },
  {
    category: "EDUCATION",
    reason: "University / course keywords",
    test: (_m, t) =>
      has(t, ["semester", "lecture", "tuition", "enrollment", "registrar", "assignment", "course", "exam", "professor", "campus", "scholarship"]),
  },

  // --- Finance ---
  {
    category: "FINANCE",
    reason: "From a bank / payment provider",
    test: (m) => domainEndsWith(m.fromDomain, FINANCE_DOMAINS),
  },
  {
    category: "FINANCE",
    reason: "Billing / payment keywords",
    test: (_m, t) =>
      has(t, ["invoice", "payment due", "statement", "balance due", "autopay", "overdue", "bill is ready", "minimum payment"]),
  },

  // --- Receipts ---
  {
    category: "RECEIPTS",
    reason: "Order/receipt confirmation language",
    test: (_m, t) =>
      has(t, ["your receipt", "order confirmation", "order #", "your order", "payment received", "thanks for your purchase"]),
  },

  // --- Travel ---
  {
    category: "TRAVEL",
    reason: "From a travel / transport provider",
    test: (m) => domainEndsWith(m.fromDomain, TRAVEL_DOMAINS),
  },
  {
    category: "TRAVEL",
    reason: "Booking / itinerary keywords",
    test: (_m, t) =>
      has(t, ["itinerary", "boarding pass", "check-in", "reservation", "flight", "hotel booking", "departure"]),
  },

  // --- Health ---
  {
    category: "HEALTH",
    reason: "From a healthcare provider",
    test: (m) => domainEndsWith(m.fromDomain, HEALTH_DOMAINS),
  },
  {
    category: "HEALTH",
    reason: "Medical / appointment keywords",
    test: (_m, t) =>
      has(t, ["appointment", "prescription", "test results", "doctor", "clinic", "lab results", "vaccination"]),
  },

  // --- Shopping ---
  {
    category: "SHOPPING",
    reason: "From a retailer",
    test: (m) => domainEndsWith(m.fromDomain, SHOPPING_DOMAINS),
  },
  {
    category: "SHOPPING",
    reason: "Shipping / delivery keywords",
    test: (_m, t) =>
      has(t, ["shipped", "out for delivery", "tracking number", "your package", "delivered"]),
  },

  // --- Work ---
  {
    category: "WORK",
    reason: "Recruiting / job keywords",
    test: (_m, t) =>
      has(t, ["interview", "job application", "your application", "offer letter", "recruiter", "hiring", "position at"]),
  },
  {
    category: "WORK",
    reason: "Workplace collaboration tools",
    test: (m) =>
      domainIncludes(m.fromDomain, ["slack.com", "atlassian", "notion.so", "asana.com", "linear.app", "github.com", "gitlab.com"]),
  },
];

const PERSONAL_WEBMAIL = [
  "gmail.com", "outlook.com", "hotmail.com", "yahoo.com", "icloud.com",
  "proton.me", "protonmail.com", "live.com", "me.com",
];

export function categorize(m: DetectInput): CategoryResult {
  const text = `${m.subject}\n${m.snippet}\n${m.bodyText}`.toLowerCase();

  for (const rule of RULES) {
    if (rule.test(m, text)) {
      return { category: rule.category, reasons: [rule.reason] };
    }
  }

  // A real person writing from a webmail account (not a no-reply automation)
  // is treated as Personal; everything else is Other.
  const isNoReply = /no[-_.]?reply|do[-_.]?not[-_.]?reply/i.test(m.fromEmail);
  if (!isNoReply && domainEndsWith(m.fromDomain, PERSONAL_WEBMAIL)) {
    return { category: "PERSONAL", reasons: ["From a personal email address"] };
  }

  return { category: "OTHER", reasons: [] };
}
