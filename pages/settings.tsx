import type { GetServerSidePropsContext } from "next";
import Head from "next/head";
import { getAuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/layout/app-shell";
import { TelegramConnect } from "@/components/settings/telegram-connect";

interface Props {
  user: { name: string | null; email: string | null; image: string | null };
  telegram: { linked: boolean; username: string | null };
}

export default function Settings({ user, telegram }: Props) {
  return (
    <>
      <Head>
        <title>Settings · Pulse</title>
      </Head>
      <AppShell user={user}>
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage how Pulse reaches you.
          </p>
        </div>

        <div className="max-w-xl space-y-6">
          <TelegramConnect
            initialLinked={telegram.linked}
            initialUsername={telegram.username}
          />
        </div>
      </AppShell>
    </>
  );
}

export async function getServerSideProps(ctx: GetServerSidePropsContext) {
  const session = await getAuthSession(ctx);
  if (!session?.user?.id) {
    return { redirect: { destination: "/", permanent: false } };
  }

  const account = await prisma.telegramAccount.findUnique({
    where: { userId: session.user.id },
    select: { linkedAt: true, username: true },
  });

  return {
    props: {
      user: {
        name: session.user.name ?? null,
        email: session.user.email ?? null,
        image: session.user.image ?? null,
      },
      telegram: {
        linked: Boolean(account?.linkedAt),
        username: account?.username ?? null,
      },
    },
  };
}
