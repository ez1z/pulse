import { useCallback, useEffect, useRef, useState } from "react";
import type { GetServerSidePropsContext } from "next";
import Head from "next/head";
import { useRouter } from "next/router";
import { Search as SearchIcon, Loader2 } from "lucide-react";
import type { Category } from "@prisma/client";
import { getAuthSession } from "@/lib/auth";
import { AppShell } from "@/components/layout/app-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { MessageRow } from "@/components/dashboard/message-row";
import { CATEGORY_META } from "@/lib/categories";
import { cn } from "@/lib/utils/cn";
import type { DashboardMessage } from "@/lib/dashboard";

interface Props {
  user: { name: string | null; email: string | null; image: string | null };
}

const CATEGORIES = Object.keys(CATEGORY_META) as Category[];

export default function SearchPage({ user }: Props) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState<Category | null>(null);
  const [results, setResults] = useState<DashboardMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hydrated = useRef(false);

  // Hydrate state from URL on first router-ready tick
  useEffect(() => {
    if (!router.isReady || hydrated.current) return;
    hydrated.current = true;
    setQ((router.query.q as string) ?? "");
    setCategory((router.query.category as Category) ?? null);
  }, [router.isReady, router.query.q, router.query.category]);

  const search = useCallback(async (query: string, cat: Category | null) => {
    // Keep URL in sync (shallow — no full re-render)
    const params: Record<string, string> = {};
    if (query.trim()) params.q = query.trim();
    if (cat) params.category = cat;
    router.replace({ pathname: "/search", query: params }, undefined, { shallow: true });

    if (!query.trim() && !cat) {
      setResults([]);
      setTouched(false);
      return;
    }
    setLoading(true);
    setTouched(true);
    const urlParams = new URLSearchParams();
    if (query.trim()) urlParams.set("q", query.trim());
    if (cat) urlParams.set("category", cat);
    try {
      const res = await fetch(`/api/search?${urlParams}`);
      const data = await res.json();
      setResults(data.results ?? []);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (!router.isReady) return;
    clearTimeout(debounce.current);
    debounce.current = setTimeout(() => search(q, category), 250);
    return () => clearTimeout(debounce.current);
  }, [q, category, search, router.isReady]);

  return (
    <>
      <Head>
        <title>Search · Pulse</title>
      </Head>
      <AppShell user={user}>
        <h1 className="mb-4 text-2xl font-semibold tracking-tight">Search</h1>

        <div className="relative">
          <SearchIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          {loading && (
            <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden />
          )}
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by sender, subject, or content…"
            aria-label="Search emails"
            className="h-11 w-full rounded-lg border border-input bg-card pl-10 pr-10 text-sm outline-none transition-shadow placeholder:text-muted-foreground focus:ring-2 focus:ring-ring"
          />
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
          {CATEGORIES.map((c) => {
            const meta = CATEGORY_META[c];
            const active = category === c;
            return (
              <button
                key={c}
                onClick={() => setCategory(active ? null : c)}
                aria-pressed={active}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors",
                  active
                    ? "border-foreground bg-foreground text-background"
                    : "border-border text-muted-foreground hover:text-foreground"
                )}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} aria-hidden />
                {meta.label}
              </button>
            );
          })}
        </div>

        <div className="mt-6">
          {!touched ? (
            <EmptyState
              icon={SearchIcon}
              title="Search your inbox"
              description="Find anything you've received — filter by category or type to begin."
            />
          ) : results.length === 0 && !loading ? (
            <EmptyState
              icon={SearchIcon}
              title="No matches"
              description="Try a different term or category."
            />
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border bg-card">
              {results.map((m) => (
                <MessageRow key={m.id} message={m} />
              ))}
            </div>
          )}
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
  return {
    props: {
      user: {
        name: session.user.name ?? null,
        email: session.user.email ?? null,
        image: session.user.image ?? null,
      },
    },
  };
}
