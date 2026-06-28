// Routes an incoming Telegram update to a command handler. Shared by the
// webhook route (production) and the dev long-poller, so command behaviour is
// defined in exactly one place.

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getDashboardData } from "@/lib/dashboard";
import { sendMessage } from "./client";
import {
  renderHelp,
  renderToday,
  renderReminders,
  renderSignals,
  renderSearch,
} from "./render";

/**
 * Public URL of the Pulse web app, used in help/onboarding text. NEXTAUTH_URL
 * is localhost in dev (and the bot handler runs inside the local dev server),
 * so we never let a localhost value leak into user-facing messages — fall back
 * to the production URL instead.
 */
const PRODUCTION_APP_URL = "https://pulsemvp.vercel.app";
const APP_URL = (() => {
  const candidate = process.env.NEXTAUTH_URL ?? PRODUCTION_APP_URL;
  return /\blocalhost\b|127\.0\.0\.1/.test(candidate)
    ? PRODUCTION_APP_URL
    : candidate;
})();

export interface TelegramUpdate {
  message?: {
    chat: { id: number };
    from?: { username?: string; first_name?: string };
    text?: string;
  };
}

export async function handleUpdate(update: TelegramUpdate): Promise<void> {
  const msg = update.message;
  if (!msg?.text) return;

  const chatId = msg.chat.id;
  const text = msg.text.trim();
  const [rawCmd, ...rest] = text.split(/\s+/);
  // Normalise "/today@PulseBot" -> "/today".
  const cmd = rawCmd.toLowerCase().replace(/@.*$/, "");
  const arg = rest.join(" ").trim();

  if (cmd === "/start") {
    return handleStart(chatId, arg, msg.from);
  }

  const account = await prisma.telegramAccount.findUnique({
    where: { chatId: String(chatId) },
  });
  const linked = Boolean(account?.linkedAt);

  // /help works in any state and explains what to do next when unlinked.
  if (cmd === "/help") {
    await sendMessage(chatId, renderHelp(linked, APP_URL));
    return;
  }

  if (!account?.linkedAt) {
    await sendMessage(chatId, renderHelp(false, APP_URL));
    return;
  }
  const userId = account.userId;

  switch (cmd) {
    case "/today":
    case "/brief": {
      const data = await getDashboardData(userId);
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { name: true },
      });
      await sendMessage(chatId, renderToday(data, user?.name));
      return;
    }
    case "/reminders": {
      const data = await getDashboardData(userId);
      await sendMessage(chatId, renderReminders(data));
      return;
    }
    case "/signals": {
      const signals = await prisma.signal.findMany({
        where: { userId, dismissed: false, message: { isArchived: false } },
        orderBy: [{ dueDate: "asc" }, { confidence: "desc" }],
        take: 30,
        select: {
          type: true,
          title: true,
          reason: true,
          dueDate: true,
          amount: true,
          currency: true,
        },
      });
      await sendMessage(chatId, renderSignals(signals));
      return;
    }
    case "/search": {
      if (!arg) {
        await sendMessage(chatId, "Usage: <code>/search invoice</code>");
        return;
      }
      const where: Prisma.MessageWhereInput = {
        userId,
        OR: [
          { subject: { contains: arg, mode: "insensitive" } },
          { snippet: { contains: arg, mode: "insensitive" } },
          { bodyText: { contains: arg, mode: "insensitive" } },
          { fromName: { contains: arg, mode: "insensitive" } },
          { fromEmail: { contains: arg, mode: "insensitive" } },
        ],
      };
      const results = await prisma.message.findMany({
        where,
        orderBy: [{ internalDate: "desc" }],
        take: 10,
        select: {
          subject: true,
          fromName: true,
          fromEmail: true,
          category: true,
          internalDate: true,
        },
      });
      await sendMessage(chatId, renderSearch(arg, results));
      return;
    }
    case "/digest": {
      const next = !account.dailyDigest;
      await prisma.telegramAccount.update({
        where: { id: account.id },
        data: { dailyDigest: next },
      });
      await sendMessage(
        chatId,
        next
          ? "Daily morning brief is <b>on</b>. I'll message you each morning."
          : "Daily morning brief is <b>off</b>. Use /today anytime."
      );
      return;
    }
    case "/stop":
    case "/unlink": {
      await prisma.telegramAccount.update({
        where: { id: account.id },
        data: { chatId: null, linkedAt: null, linkCode: null },
      });
      await sendMessage(
        chatId,
        "Unlinked. Your inbox data stays in Pulse — reconnect anytime from Settings."
      );
      return;
    }
    default:
      await sendMessage(chatId, renderHelp(true, APP_URL));
      return;
  }
}

async function handleStart(
  chatId: number,
  code: string,
  from?: { username?: string; first_name?: string }
): Promise<void> {
  // No code: either already linked, or needs to link from the app.
  const existing = await prisma.telegramAccount.findUnique({
    where: { chatId: String(chatId) },
  });
  if (!code) {
    await sendMessage(chatId, renderHelp(Boolean(existing?.linkedAt), APP_URL));
    return;
  }

  const pending = await prisma.telegramAccount.findUnique({
    where: { linkCode: code },
  });
  if (
    !pending ||
    !pending.linkCodeExpiresAt ||
    pending.linkCodeExpiresAt < new Date()
  ) {
    await sendMessage(
      chatId,
      "That link code is invalid or expired. Generate a fresh one in Pulse → Settings → Telegram."
    );
    return;
  }

  // Bind this chat to the account. A Telegram chat maps to a single Pulse user,
  // so detach the chat from any other account first.
  await prisma.$transaction([
    prisma.telegramAccount.updateMany({
      where: { chatId: String(chatId), NOT: { id: pending.id } },
      data: { chatId: null, linkedAt: null },
    }),
    prisma.telegramAccount.update({
      where: { id: pending.id },
      data: {
        chatId: String(chatId),
        username: from?.username ?? null,
        firstName: from?.first_name ?? null,
        linkedAt: new Date(),
        linkCode: null,
        linkCodeExpiresAt: null,
      },
    }),
  ]);

  await sendMessage(
    chatId,
    [
      "✅ <b>Linked.</b> Pulse will keep an eye on what matters.",
      "",
      renderHelp(true, APP_URL),
    ].join("\n")
  );
}
