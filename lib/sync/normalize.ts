import type { gmail_v1 } from "googleapis";
import type { DetectInput } from "@/lib/detect/types";

export interface NormalizedMessage extends DetectInput {
  gmailId: string;
  threadId: string;
  isUnread: boolean;
}

function header(headers: gmail_v1.Schema$MessagePartHeader[] | undefined, name: string): string {
  const h = headers?.find((x) => x.name?.toLowerCase() === name.toLowerCase());
  return h?.value ?? "";
}

/** Parse a "Display Name <addr@host>" header into parts. */
export function parseAddress(raw: string): {
  name: string;
  email: string;
  domain: string;
} {
  const match = raw.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  const email = (match ? match[2] : raw).trim().toLowerCase();
  const name = (match ? match[1] : "").trim();
  const domain = email.includes("@") ? email.split("@")[1] : "";
  return { name: name || email, email, domain };
}

function decodeBase64Url(data: string): string {
  return Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf-8");
}

/** Strip HTML to readable plain text (lightweight, no deps). */
export function htmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<\/(p|div|br|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Recursively pull the best text body out of a MIME tree. */
function extractBody(payload: gmail_v1.Schema$MessagePart | undefined): string {
  if (!payload) return "";
  const plain: string[] = [];
  const html: string[] = [];

  const walk = (part: gmail_v1.Schema$MessagePart) => {
    const mime = part.mimeType ?? "";
    const data = part.body?.data;
    if (data) {
      if (mime === "text/plain") plain.push(decodeBase64Url(data));
      else if (mime === "text/html") html.push(decodeBase64Url(data));
    }
    part.parts?.forEach(walk);
  };
  walk(payload);

  if (plain.length) return plain.join("\n").trim();
  if (html.length) return htmlToText(html.join("\n"));
  return "";
}

/** Convert a raw Gmail message (format=full) into our normalized shape. */
export function normalizeMessage(msg: gmail_v1.Schema$Message): NormalizedMessage {
  const headers = msg.payload?.headers;
  const from = parseAddress(header(headers, "From"));
  const subject = header(headers, "Subject");
  const to = header(headers, "To");
  const bodyRaw = extractBody(msg.payload);
  // Cap body length stored/scanned to keep things fast and DB lean.
  const bodyText = bodyRaw.slice(0, 20_000);

  const internalDate = msg.internalDate
    ? new Date(parseInt(msg.internalDate, 10))
    : new Date();

  const labels = msg.labelIds ?? [];

  return {
    gmailId: msg.id!,
    threadId: msg.threadId ?? msg.id!,
    subject,
    snippet: msg.snippet ?? "",
    bodyText,
    fromName: from.name,
    fromEmail: from.email,
    fromDomain: from.domain,
    toEmails: to,
    gmailLabels: labels,
    isUnread: labels.includes("UNREAD"),
    internalDate,
  };
}
