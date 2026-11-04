import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { AppIcon } from "./app-icon";
import { cn } from "@/lib/utils";

/** ProfileCard — the picker card on the lock screen (flow F24). */
export function ProfileCard({
  name,
  businessName,
  currency,
  onClick,
  className,
}: {
  name: string;
  businessName?: string;
  currency: string;
  onClick?: () => void;
  className?: string;
}) {
  const initials = name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 rounded-lg border border-rule bg-paper p-4 text-left transition-colors hover:bg-wash",
        className,
      )}
    >
      <Avatar className="size-10">
        <AvatarFallback className="bg-ink font-semibold text-paper">{initials}</AvatarFallback>
      </Avatar>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-ink">{name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {businessName ? `${businessName} · ` : ""}
          {currency}
        </span>
      </span>
      <AppIcon name="chevron-right" className="text-muted-foreground" />
    </button>
  );
}
