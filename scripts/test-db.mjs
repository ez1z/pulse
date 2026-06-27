// Test connectivity to candidate DB URLs via Prisma (warm/cold + pooler host).
import { config } from "dotenv";
config();
import { PrismaClient } from "@prisma/client";

async function tryUrl(label, url) {
  const prisma = new PrismaClient({ datasourceUrl: url });
  const t0 = Date.now();
  try {
    const r = await prisma.$queryRaw`select now() as now`;
    console.log(`${label}: OK in ${Date.now() - t0}ms`);
    await prisma.$disconnect();
    return true;
  } catch (e) {
    console.log(`${label}: FAIL in ${Date.now() - t0}ms -> ${e.message.split("\n").pop()}`);
    await prisma.$disconnect().catch(() => {});
    return false;
  }
}

const direct = process.env.DIRECT_URL;
// Derive the Neon pooler host: insert "-pooler" before the first dot.
const pooler = process.env.DATABASE_URL.replace(
  /@([^.]+)\./,
  "@$1-pooler."
);

await tryUrl("DIRECT (warm)   ", direct);
await tryUrl("POOLER (derived)", pooler);
console.log("\nDerived pooler host:", pooler.replace(/:\/\/[^:]+:[^@]+@/, "://USER:PASS@"));
