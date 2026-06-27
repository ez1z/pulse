// Mint a Telegram link code for testing without the web UI.
//
//   node scripts/telegram-link.mjs                 # uses the only/first user
//   node scripts/telegram-link.mjs you@gmail.com   # specific user by email
//
// Prints a t.me deep link — open it, press Start, and the chat is linked.
import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";
config();

const prisma = new PrismaClient();
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const code = Array.from(
  { length: 8 },
  () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]
).join("");

const email = process.argv[2];
const user = email
  ? await prisma.user.findUnique({ where: { email } })
  : await prisma.user.findFirst({ orderBy: { createdAt: "asc" } });

if (!user) {
  console.error(email ? `No user with email ${email}` : "No users found.");
  process.exit(1);
}

const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
await prisma.telegramAccount.upsert({
  where: { userId: user.id },
  create: { userId: user.id, linkCode: code, linkCodeExpiresAt: expiresAt },
  update: { linkCode: code, linkCodeExpiresAt: expiresAt },
});

const bot = process.env.TELEGRAM_BOT_USERNAME ?? "<bot>";
console.log(`User:   ${user.email ?? user.id}`);
console.log(`Code:   ${code}  (valid 15 min)`);
console.log(`Link:   https://t.me/${bot}?start=${code}`);
await prisma.$disconnect();
