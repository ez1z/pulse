import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { signOut } from "next-auth/react";
import {
  LayoutGrid,
  Search,
  CalendarClock,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

const NAV = [
  { href: "/dashboard", label: "Today", icon: LayoutGrid },
  { href: "/search", label: "Search", icon: Search },
  { href: "/timeline", label: "Timeline", icon: CalendarClock },
];

function Logo() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2 font-semibold">
      <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary text-primary-foreground text-xs">
        P
      </span>
      <span className="tracking-tight">Pulse</span>
    </Link>
  );
}

export function AppShell({
  children,
  user,
}: {
  children: React.ReactNode;
  user?: { name?: string | null; email?: string | null; image?: string | null };
}) {
  const router = useRouter();

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[240px_1fr]">
      {/* Sidebar */}
      <aside className="hidden border-r border-border bg-subtle/50 lg:flex lg:flex-col">
        <div className="px-5 py-5">
          <Logo />
        </div>
        <nav className="flex-1 space-y-0.5 px-3">
          {NAV.map((item) => {
            const active = router.pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                  active
                    ? "bg-card text-foreground shadow-xs font-medium"
                    : "text-muted-foreground hover:bg-card/60 hover:text-foreground"
                )}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="space-y-3 px-5 py-4">
          <div className="flex items-center gap-2 text-2xs text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5" />
            Read-only Gmail access
          </div>
          {user && (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{user.name}</p>
                <p className="truncate text-2xs text-muted-foreground">
                  {user.email}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => signOut({ callbackUrl: "/" })}
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-h-screen flex-col">
        {/* Mobile top bar */}
        <header className="flex items-center justify-between border-b border-border px-4 py-3 lg:hidden">
          <Logo />
          <nav className="flex items-center gap-1">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-md p-2 text-muted-foreground",
                  router.pathname === item.href && "bg-muted text-foreground"
                )}
                aria-label={item.label}
              >
                <item.icon className="h-4 w-4" />
              </Link>
            ))}
            <ThemeToggle />
          </nav>
        </header>

        {/* Desktop header */}
        <div className="hidden items-center justify-end border-b border-border px-6 py-3 lg:flex">
          <ThemeToggle />
        </div>

        <main className="flex-1 animate-fade-in px-4 py-6 lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-4xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
