import { moneyParts } from "@simple-tax/core";
import { cn } from "cn";
import { useCurrency } from "@/lib/profile-context";

/**
 * MetricStat — two-tier figure: mono caps label, big digits, with the
 * currency symbol and decimals at ~45% size in secondary text.
 */
export function MetricStat({
  label,
  kobo,
  hint,
  className,
}: {
  label: string;
  kobo: number;
  hint?: string;
  className?: string;
}) {
  const { symbol, whole, fraction, negative } = moneyParts(kobo, useCurrency());
  return (
    <div className={cn("min-w-0 space-y-2", className)}>
      <p className="label-mono">{label}</p>
      <p className="flex items-baseline font-semibold tracking-tight text-ink tabular-nums">
        <span className="mr-0.5 text-[14px] text-muted-foreground">
          {negative && "−"}
          {symbol}
        </span>
        <span className="text-[32px] leading-none">{whole}</span>
        <span className="text-[14px] text-muted-foreground">{fraction}</span>
      </p>
      {hint && <p className="text-caption text-muted-foreground">{hint}</p>}
    </div>
  );
}
