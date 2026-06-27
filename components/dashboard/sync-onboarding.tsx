import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { Mail, Loader2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

type Phase = "idle" | "syncing" | "done" | "error";

/**
 * Drives the initial backfill by polling /api/sync/start until done, then
 * refreshes the page so the dashboard renders server-side with real data.
 */
export function SyncOnboarding({ autoStart = true }: { autoStart?: boolean }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("idle");
  const [processed, setProcessed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);

  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setPhase("syncing");
    setError(null);
    try {
      // Loop chunks until the backfill reports completion.
      for (let i = 0; i < 400; i++) {
        const res = await fetch("/api/sync/start", { method: "POST" });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || "Sync failed");
        }
        const data = await res.json();
        setProcessed((p) => p + (data.processed ?? 0));
        if (data.done) {
          setPhase("done");
          router.replace(router.asPath);
          return;
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sync failed");
      setPhase("error");
    } finally {
      running.current = false;
    }
  }, [router]);

  useEffect(() => {
    if (autoStart) run();
  }, [autoStart, run]);

  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-border bg-card px-6 py-16 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-subtle text-accent">
        {phase === "error" ? (
          <AlertCircle className="h-6 w-6" />
        ) : phase === "syncing" ? (
          <Loader2 className="h-6 w-6 animate-spin" />
        ) : (
          <Mail className="h-6 w-6" />
        )}
      </div>

      <h2 className="mt-4 text-base font-semibold">
        {phase === "error"
          ? "We hit a snag"
          : phase === "done"
          ? "All set"
          : "Setting up your inbox"}
      </h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        {phase === "error"
          ? error
          : "Pulse is reading your recent emails and organizing them. This runs once and takes a moment."}
      </p>

      {phase === "syncing" && processed > 0 && (
        <p className="mt-3 text-2xs tabular-nums text-muted-foreground">
          {processed} emails organized…
        </p>
      )}

      {phase === "error" && (
        <Button className="mt-5" onClick={run}>
          Try again
        </Button>
      )}
    </div>
  );
}
