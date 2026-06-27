# Pulse

An attention layer on top of your inbox. Pulse connects to Gmail (read-only),
organizes your mail with transparent rules (no AI required), and answers one
question: **"What do I need to pay attention to today?"**

This repo is the MVP — the free, non-AI core. Premium AI features (summaries,
semantic search, the AI-conversation vault) are a documented future phase.

## Stack

- **Next.js** (Pages Router) + **TypeScript** + **Tailwind CSS**
- **Prisma** + **PostgreSQL** (Neon)
- **NextAuth.js** — Google OAuth, `gmail.readonly`
- **Gmail API** (`googleapis`)
- Deploy: **Vercel** + Vercel Cron

## How it works

1. **Auth** — sign in with Google (offline access) to grant read-only Gmail.
2. **Backfill** — `lib/sync/backfill.ts` pulls the last `BACKFILL_MONTHS` of
   mail in resumable chunks (`/api/sync/start`, polled by the client).
3. **Detection** — pure functions in `lib/detect/` categorize each message and
   extract signals (deadlines, payments, interviews, exams, visa, events,
   appointments). Every signal carries a human-readable **reason**.
4. **Dashboard** — `/dashboard` renders "Coming up", "Needs attention", and a
   category breakdown, server-side.
5. **Incremental sync** — `lib/sync/incremental.ts` uses the Gmail History API;
   `/api/cron/sync` runs it on a schedule (guarded by `CRON_SECRET`).

## Local setup

```bash
npm install
cp .env.example .env        # fill in the values below
npm run db:migrate          # create the schema in Neon
npm run dev                 # http://localhost:3000
```

### Environment

See `.env.example`. You'll need:

- A **Neon** Postgres database (`DATABASE_URL` pooled, `DIRECT_URL` direct).
- A **Google OAuth client** (Web) with redirect URI
  `http://localhost:3000/api/auth/callback/google`, and the Gmail API enabled.
  Add the `.../auth/gmail.readonly` scope to the OAuth consent screen.
- `NEXTAUTH_SECRET` (`openssl rand -base64 32`) and `CRON_SECRET`.

## Scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Dev server |
| `npm run build` | Generate Prisma client + production build |
| `npm test` | Run detection unit tests (Vitest) |
| `npm run db:migrate` | Prisma migrate (dev) |
| `npm run db:studio` | Inspect data in Prisma Studio |

## Tests

Detection rules are pure and unit-tested: `lib/detect/detect.test.ts`. Run with
`npm test`.

## Notes / free-tier constraints

- Vercel Hobby cron runs **once per day**. For more frequent incremental sync,
  point an external pinger (e.g. cron-job.org) at `/api/cron/sync?secret=...`.
- Message bodies are stored (capped at 20k chars) to power search offline.
- Privacy: read-only scope only; no send/modify. Account deletion cascades all
  data via Prisma relations.
