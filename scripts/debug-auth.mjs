// Quick diagnostic: did the OAuth flow persist anything?
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

const [users, accounts, sessions, emailAccounts, messages] = await Promise.all([
  prisma.user.findMany({ select: { id: true, email: true, name: true } }),
  prisma.account.findMany({
    select: {
      provider: true,
      scope: true,
      refresh_token: true,
      access_token: true,
      expires_at: true,
    },
  }),
  prisma.session.count(),
  prisma.emailAccount.count(),
  prisma.message.count(),
]);

console.log("users:", JSON.stringify(users, null, 2));
console.log(
  "accounts:",
  JSON.stringify(
    accounts.map((a) => ({
      provider: a.provider,
      scope: a.scope,
      hasRefresh: !!a.refresh_token,
      hasAccess: !!a.access_token,
      expires_at: a.expires_at,
    })),
    null,
    2
  )
);
console.log("sessions:", sessions);
console.log("emailAccounts:", emailAccounts);
console.log("messages:", messages);

await prisma.$disconnect();
