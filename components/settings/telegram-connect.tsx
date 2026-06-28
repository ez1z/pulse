import { useCallback, useRef, useState } from "react";
import {
  Send,
  Check,
  Loader2,
  ExternalLink,
  AlertCircle,
  Unplug,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Props {
  initialLinked: boolean;
  initialUsername: string | null;
}

interface LinkCode {
  code: string;
  url: string;
  expiresAt: string;
}

/**
 * Connect/disconnect a Telegram chat. "Connect" mints a short-lived code and a
 * t.me deep link; we then poll connection status so the card flips to
 * "Connected" the moment the user presses Start in Telegram.
 */
export function TelegramConnect({ initialLinked, initialUsername }: Props) {
  const [linked, setLinked] = useState(initialLinked);
  const [username, setUsername] = useState(initialUsername);
  const [code, setCode] = useState<LinkCode | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const polling = useRef(false);

  const pollUntilLinked = useCallback(async () => {
    if (polling.current) return;
    polling.current = true;
    // Poll for up to ~5 minutes (the code's lifetime).
    for (let i = 0; i < 100; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      try {
        const res = await fetch("/api/telegram/status");
        if (!res.ok) continue;
        const data = await res.json();
        if (data.linked) {
          setLinked(true);
          setUsername(data.username ?? null);
          setCode(null);
          break;
        }
      } catch {
        /* keep polling */
      }
    }
    polling.current = false;
  }, []);

  const connect = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/telegram/link-code", { method: "POST" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Could not start linking");
      }
      const data: LinkCode = await res.json();
      setCode(data);
      window.open(data.url, "_blank", "noopener");
      pollUntilLinked();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start linking");
    } finally {
      setBusy(false);
    }
  }, [pollUntilLinked]);

  const disconnect = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/telegram/disconnect", { method: "POST" });
      if (!res.ok) throw new Error("Could not disconnect");
      setLinked(false);
      setUsername(null);
      setCode(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not disconnect");
    } finally {
      setBusy(false);
    }
  }, []);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Send className="h-4 w-4 text-accent" aria-hidden />
          Telegram
        </CardTitle>
        {linked && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <Check className="h-3.5 w-3.5" aria-hidden />
            Connected
          </span>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {linked ? (
          <>
            <p className="text-sm text-muted-foreground">
              Your daily brief and reminders go to Telegram
              {username ? (
                <>
                  {" "}
                  as <span className="font-medium text-foreground">@{username}</span>
                </>
              ) : null}
              . Message the bot with <code className="rounded bg-muted px-1 py-0.5 text-xs">/today</code> anytime, or{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">/digest</code> to toggle the morning brief.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={disconnect}
              disabled={busy}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Unplug className="h-4 w-4" />
              )}
              Disconnect
            </Button>
          </>
        ) : code ? (
          <>
            <ol className="space-y-2 text-sm text-muted-foreground">
              <li>
                1. Open the bot — we opened it in a new tab. If nothing happened,{" "}
                <a
                  href={code.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-accent underline-offset-2 hover:underline"
                >
                  tap here
                </a>
                .
              </li>
              <li>
                2. Press <span className="font-medium text-foreground">Start</span>{" "}
                in Telegram. That&apos;s it — this page updates automatically.
              </li>
            </ol>
            <p className="text-xs text-muted-foreground">
              Trouble with the link? Send the bot:{" "}
              <code className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium text-foreground">
                /start {code.code}
              </code>
            </p>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              Waiting for you to press Start…
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Get your daily “what matters today” brief and reminders in
              Telegram, and ask Pulse things like{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">/search invoice</code>{" "}
              on the go.
            </p>
            <Button onClick={connect} disabled={busy}>
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Connect Telegram
              {!busy && <ExternalLink className="h-3.5 w-3.5 opacity-70" />}
            </Button>
          </>
        )}

        {error && (
          <p className="flex items-center gap-1.5 text-xs text-danger">
            <AlertCircle className="h-3.5 w-3.5" aria-hidden />
            {error}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
