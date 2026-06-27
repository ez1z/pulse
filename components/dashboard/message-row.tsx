import { ReasonChip } from "@/components/ui/badge";
import { CATEGORY_META } from "@/lib/categories";
import { receivedLabel } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import type { DashboardMessage } from "@/lib/dashboard";

export function MessageRow({ message }: { message: DashboardMessage }) {
  const meta = CATEGORY_META[message.category];

  return (
    <div className="flex items-start gap-3 px-5 py-3 transition-colors hover:bg-subtle">
      <span
        className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", meta.dot)}
        title={meta.label}
        aria-label={meta.label}
      />

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p
            className={cn(
              "truncate text-sm",
              message.isUnread ? "font-semibold" : "font-medium"
            )}
          >
            {message.subject || "(no subject)"}
          </p>
          <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">
            {receivedLabel(new Date(message.internalDate))}
          </span>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate text-2xs text-muted-foreground">
            {message.fromName || message.fromEmail}
          </span>
          {message.topReason && (
            <ReasonChip reason={message.topReason} className="max-w-[16rem]" />
          )}
        </div>
      </div>
    </div>
  );
}
