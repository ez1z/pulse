import type { GetServerSidePropsContext } from "next";
import Head from "next/head";
import { useRouter } from "next/router";
import { signIn } from "next-auth/react";
import {
  ShieldCheck,
  Search,
  CalendarClock,
  Lock,
  AlertCircle,
} from "lucide-react";
import { getAuthSession } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";

const FEATURES = [
  {
    icon: CalendarClock,
    title: "Never miss what matters",
    body: "Deadlines, payments, interviews and appointments are detected automatically and surfaced before they pass.",
  },
  {
    icon: Search,
    title: "Find anything, fast",
    body: "Search across everything you've received — by sender, topic, or content — in one quiet place.",
  },
  {
    icon: ShieldCheck,
    title: "Transparent by design",
    body: "Every item shows why it's important. No black boxes, no guessing.",
  },
];

function GoogleMark() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.26 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"
      />
    </svg>
  );
}

const AUTH_ERRORS: Record<string, string> = {
  OAuthAccountNotLinked:
    "This email is already registered with a different sign-in method.",
  OAuthCallback: "Sign-in failed during the Google callback. Please try again.",
  Callback: "We couldn't complete sign-in. Please try again.",
  AccessDenied: "Access was denied. Make sure to grant the requested permissions.",
  Configuration: "Sign-in is misconfigured. Please contact support.",
  default: "Something went wrong signing you in. Please try again.",
};

export default function Landing() {
  const router = useRouter();
  const errorCode = router.query.error as string | undefined;
  const errorMsg = errorCode
    ? AUTH_ERRORS[errorCode] ?? AUTH_ERRORS.default
    : null;

  return (
    <>
      <Head>
        <title>Pulse — your inbox, focused</title>
        <meta
          name="description"
          content="Pulse turns an overwhelming inbox into a calm, intelligent view of what needs your attention today."
        />
      </Head>

      <div className="min-h-screen">
        <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
          <div className="flex items-center gap-2 font-semibold">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary text-primary-foreground text-xs">
              P
            </span>
            <span className="tracking-tight">Pulse</span>
          </div>
          <ThemeToggle />
        </header>

        <main className="mx-auto max-w-5xl px-6">
          {/* Hero */}
          <section className="py-16 sm:py-24 xl:py-32">
            <div className="max-w-2xl xl:max-w-3xl">
              <span className="inline-flex items-center rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
                An attention layer for your inbox
              </span>
              <h1 className="mt-5 text-4xl font-semibold tracking-tight sm:text-5xl xl:text-6xl">
                What do you need to pay attention to today?
              </h1>
              <p className="mt-4 text-lg text-muted-foreground xl:text-xl">
                Pulse connects to your Gmail (read-only) and quietly organizes it —
                surfacing deadlines, payments, and important updates so nothing slips
                through the noise.
              </p>
              {errorMsg && (
                <div className="mt-6 flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-subtle px-4 py-3 text-sm text-danger">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Button
                  size="md"
                  onClick={() => signIn("google", { callbackUrl: "/dashboard" })}
                >
                  <GoogleMark />
                  Continue with Google
                </Button>
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Lock className="h-3 w-3" />
                  Read-only access. We never send email on your behalf.
                </span>
              </div>
            </div>
          </section>

          {/* Features */}
          <section className="grid gap-4 sm:grid-cols-3">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="rounded-lg border border-border bg-card p-5 xl:p-6"
              >
                <f.icon className="h-5 w-5 text-accent" />
                <h3 className="mt-3 text-sm font-semibold xl:text-base">{f.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{f.body}</p>
              </div>
            ))}
          </section>
        </main>

        <footer className="mx-auto flex max-w-5xl items-center justify-between px-6 py-8 mt-16 border-t border-border">
          <span className="text-xs text-muted-foreground">© {new Date().getFullYear()} Pulse</span>
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5" />
            Gmail read-only · we never send on your behalf
          </span>
        </footer>
      </div>
    </>
  );
}

export async function getServerSideProps(ctx: GetServerSidePropsContext) {
  const session = await getAuthSession(ctx);
  if (session) {
    return { redirect: { destination: "/dashboard", permanent: false } };
  }
  return { props: {} };
}
