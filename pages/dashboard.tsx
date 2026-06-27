import type { GetServerSidePropsContext } from "next";
import Head from "next/head";
import Link from "next/link";
import { format } from "date-fns";
import { Bell, Inbox, CalendarClock, Sparkles } from "lucide-react";
import { getAuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getDashboardData, type DashboardData } from "@/lib/dashboard";
import { CATEGORY_META } from "@/lib/categories";
import { AppShell } from "@/components/layout/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SyncOnboarding } from "@/components/dashboard/sync-onboarding";
import { SignalRow } from "@/components/dashboard/signal-row";
import { MessageRow } from "@/components/dashboard/message-row";

interface Props {
  user: { name: string | null; email: string | null; image: string | null };
  needsSync: boolean;
  syncing: boolean;
  data: DashboardData | null;
}

function greeting(name?: string | null) {
  const h = new Date().getHours();
  const part = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  const first = name?.split(" ")[0];
  return first ? `${part}, ${first}` : part;
}

export default function Dashboard({ user, needsSync, syncing, data }: Props) {
  return (
    <>
      <Head>
        <title>Today · Pulse</title>
      </Head>
      <AppShell user={user}>
        <div className="mb-6">
          <p className="text-2xs uppercase tracking-wide text-muted-foreground">
            {format(new Date(), "EEEE, MMMM d")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            {greeting(user.name)}
          </h1>
          {!needsSync && (
            <p className="mt-1 text-sm text-muted-foreground">
              Here&apos;s what needs your attention today.
            </p>
          )}
        </div>

        {needsSync ? (
          <SyncOnboarding />
        ) : (
          <DashboardBody data={data!} syncing={syncing} />
        )}
      </AppShell>
    </>
  );
}

function DashboardBody({
  data,
  syncing,
}: {
  data: DashboardData;
  syncing: boolean;
}) {
  return (
    <div className="space-y-6">
      {syncing && (
        <div className="flex items-center gap-2 rounded-lg border border-border bg-subtle px-4 py-2.5 text-2xs text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5 animate-pulse" />
          Still organizing older emails in the background…
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Tracked" value={data.stats.total} icon={Inbox} />
        <Stat label="Unread" value={data.stats.unread} icon={Bell} />
        <Stat label="Open items" value={data.stats.signals} icon={CalendarClock} />
      </div>

      {/* Upcoming / attention */}
      <Card>
        <CardHeader>
          <CardTitle>Coming up</CardTitle>
          <span className="text-xs text-muted-foreground">
            Deadlines, payments & events
          </span>
        </CardHeader>
        <CardContent className="px-0 py-1">
          {data.upcoming.length === 0 ? (
            <div className="px-5 py-6">
              <EmptyState
                icon={CalendarClock}
                title="Nothing on the horizon"
                description="No upcoming deadlines, payments, or events were detected. You're clear."
                className="border-0 py-8"
              />
            </div>
          ) : (
            <div className="divide-y divide-border">
              {data.upcoming.map((s) => (
                <SignalRow key={s.id} signal={s} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Needs attention</CardTitle>
          <span className="text-xs text-muted-foreground">
            Important recent emails
          </span>
        </CardHeader>
        <CardContent className="px-0 py-1">
          {data.attention.length === 0 ? (
            <div className="px-5 py-6">
              <EmptyState
                icon={Inbox}
                title="A calm inbox"
                description="No high-priority emails right now. We'll surface things here as they arrive."
                className="border-0 py-8"
              />
            </div>
          ) : (
            <div className="divide-y divide-border">
              {data.attention.map((m) => (
                <MessageRow key={m.id} message={m} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Categories */}
      {data.categoryCounts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>By category</CardTitle>
            <span className="text-xs text-muted-foreground">Last 30 days</span>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {data.categoryCounts.map(({ category, count }) => {
                const meta = CATEGORY_META[category];
                return (
                  <Link
                    key={category}
                    href={`/search?category=${category}`}
                    className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-xs transition-colors hover:border-foreground/30 hover:bg-muted/50"
                  >
                    <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                    <span className="font-medium">{meta.label}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {count}
                    </span>
                  </Link>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number;
  icon: typeof Inbox;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 py-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-md bg-muted text-muted-foreground">
          <Icon className="h-4 w-4" />
        </div>
        <div>
          <p className="text-xl font-semibold tabular-nums leading-none">
            {value}
          </p>
          <p className="mt-1 text-2xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export async function getServerSideProps(ctx: GetServerSidePropsContext) {
  const session = await getAuthSession(ctx);
  if (!session?.user?.id) {
    return { redirect: { destination: "/", permanent: false } };
  }

  const userId = session.user.id;
  const [account, messageCount] = await Promise.all([
    prisma.emailAccount.findFirst({ where: { userId } }),
    prisma.message.count({ where: { userId } }),
  ]);

  const needsSync = messageCount === 0;
  const syncing = account?.syncState === "BACKFILLING" && messageCount > 0;
  const data = needsSync ? null : await getDashboardData(userId);

  return {
    props: {
      user: {
        name: session.user.name ?? null,
        email: session.user.email ?? null,
        image: session.user.image ?? null,
      },
      needsSync,
      syncing,
      data,
    },
  };
}
