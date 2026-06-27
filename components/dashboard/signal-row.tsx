import { Badge, ReasonChip } from "@/components/ui/badge";
import { SIGNAL_META } from "@/lib/categories";
import { dueLabel, dueTone, formatAmount } from "@/lib/utils/format";
import type { DashboardSignal } from "@/lib/dashboard";

export function SignalRow({ signal }: { signal: DashboardSignal }) {
  const meta = SIGNAL_META[signal.type];
  const due = signal.dueDate ? new Date(signal.dueDate) : null;

  return (
    <div className="flex items-start gap-3 px-5 py-3 transition-colors hover:bg-subtle">
      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <meta.icon className="h-4 w-4" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-medium">{signal.title}</p>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-2xs text-muted-foreground">{meta.label}</span>
          {signal.amount != null && (
            <span className="text-2xs font-medium tabular-nums text-foreground">
              {formatAmount(signal.amount, signal.currency)}
            </span>
          )}
          <ReasonChip reason={signal.reason} className="max-w-[16rem]" />
        </div>
      </div>

      {due && (
        <Badge tone={dueTone(due)} className="shrink-0 tabular-nums">
          {dueLabel(due)}
        </Badge>
      )}
    </div>
  );
}
