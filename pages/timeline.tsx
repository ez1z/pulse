import type { GetServerSidePropsContext } from "next";
import Head from "next/head";
import { format } from "date-fns";
import { CalendarClock } from "lucide-react";
import { getAuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/layout/app-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { ReasonChip } from "@/components/ui/badge";
import { SIGNAL_META } from "@/lib/categories";
import { formatAmount } from "@/lib/utils/format";

interface TimelineItem {
  id: string;
  type: keyof typeof SIGNAL_META;
  title: string;
  reason: string;
  date: string;
  amount: number | null;
  currency: string | null;
}

interface Props {
  user: { name: string | null; email: string | null; image: string | null };
  items: TimelineItem[];
}

function TimelineGroups({ items }: { items: TimelineItem[] }) {
  const grouped = items.reduce<Record<string, TimelineItem[]>>((acc, item) => {
    const key = format(new Date(item.date), "MMMM yyyy");
    (acc[key] ??= []).push(item);
    return acc;
  }, {});

  return (
    <div className="space-y-8">
      {Object.entries(grouped).map(([month, monthItems]) => (
        <div key={month}>
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {month}
          </p>
          <ol className="relative space-y-1 border-l border-border pl-6">
            {monthItems.map((item) => {
              const meta = SIGNAL_META[item.type];
              return (
                <li key={item.id} className="relative py-3">
                  <span className="absolute -left-[31px] flex h-5 w-5 items-center justify-center rounded-full border border-border bg-card text-muted-foreground">
                    <meta.icon className="h-3 w-3" aria-hidden />
                  </span>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {format(new Date(item.date), "MMM d, yyyy")}
                    <span className="mx-1.5 opacity-40">·</span>
                    {meta.label}
                  </p>
                  <p className="mt-0.5 text-sm font-medium">{item.title}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                    {item.amount != null && (
                      <span className="text-xs font-medium tabular-nums">
                        {formatAmount(item.amount, item.currency)}
                      </span>
                    )}
                    <ReasonChip reason={item.reason} className="max-w-[20rem]" />
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </div>
  );
}

export default function Timeline({ user, items }: Props) {
  return (
    <>
      <Head>
        <title>Timeline · Pulse</title>
      </Head>
      <AppShell user={user}>
        <h1 className="mb-1 text-2xl font-semibold tracking-tight">Timeline</h1>
        <p className="mb-6 text-sm text-muted-foreground">
          Important moments extracted from your inbox.
        </p>

        {items.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title="No events yet"
            description="As Pulse detects deadlines, interviews, exams and trips, they'll appear here as a timeline."
          />
        ) : (
          <TimelineGroups items={items} />
        )}
      </AppShell>
    </>
  );
}

export async function getServerSideProps(ctx: GetServerSidePropsContext) {
  const session = await getAuthSession(ctx);
  if (!session?.user?.id) {
    return { redirect: { destination: "/", permanent: false } };
  }

  const signals = await prisma.signal.findMany({
    where: { userId: session.user.id, dismissed: false, dueDate: { not: null } },
    orderBy: { dueDate: "desc" },
    take: 100,
  });

  const items: TimelineItem[] = signals.map((s) => ({
    id: s.id,
    type: s.type,
    title: s.title,
    reason: s.reason,
    date: s.dueDate!.toISOString(),
    amount: s.amount,
    currency: s.currency,
  }));

  return {
    props: {
      user: {
        name: session.user.name ?? null,
        email: session.user.email ?? null,
        image: session.user.image ?? null,
      },
      items,
    },
  };
}
