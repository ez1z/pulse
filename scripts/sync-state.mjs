// Quick snapshot of auth + sync rows so we can see how far backfill got.
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

const users = await prisma.user.count();
const accounts = await prisma.account.count();
const sessions = await prisma.session.count();
const emailAccounts = await prisma.emailAccount.findMany({
  select: { emailAddress: true, syncState: true, historyId: true, backfillCursor: true, lastSyncedAt: true },
});
const messages = await prisma.message.count();
const signals = await prisma.signal.count();

console.log(JSON.stringify({ users, accounts, sessions, emailAccounts, messages, signals }, null, 2));
await prisma.$disconnect();
