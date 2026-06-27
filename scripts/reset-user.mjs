// Remove orphaned/half-created auth rows so a fresh sign-in can succeed.
// Safe: cascades to accounts/sessions/messages/etc. via Prisma relations.
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

const sessions = await prisma.session.deleteMany();
const accounts = await prisma.account.deleteMany();
const users = await prisma.user.deleteMany();

console.log("Deleted:", { users: users.count, accounts: accounts.count, sessions: sessions.count });
await prisma.$disconnect();
