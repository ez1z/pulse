import * as React from "react";
import { Info } from "lucide-react";
import { cn } from "@/lib/utils/cn";

type Tone = "neutral" | "accent" | "success" | "warning" | "danger";

const tones: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground",
  accent: "bg-accent-subtle text-accent",
  success: "bg-success-subtle text-success",
  warning: "bg-warning-subtle text-warning",
  danger: "bg-danger-subtle text-danger",
};

export function Badge({
  tone = "neutral",
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-2xs font-medium",
        tones[tone],
        className
      )}
      {...props}
    />
  );
}

/**
 * Explains *why* an item is surfaced — central to Pulse's transparency promise.
 */
export function ReasonChip({
  reason,
  className,
}: {
  reason: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-2xs text-muted-foreground",
        className
      )}
      title={reason}
    >
      <Info className="h-3 w-3 shrink-0 opacity-60" />
      <span className="truncate">{reason}</span>
    </span>
  );
}
