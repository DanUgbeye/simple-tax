import type { Profile } from "@simple-tax/core";
import { cn } from "@/lib/utils";
import { AppIcon } from "./app-icon";

const SYMBOLS: Record<string, string> = { NGN: "₦", USD: "$", GBP: "£", EUR: "€" };

export function initials(name?: string) {
  return (name ?? "?")
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** "Personal · ₦ NGN" / "Balogun Studio · $ USD". */
export const profileDetail = (p: Profile) => `${p.businessName || "Personal"} · ${SYMBOLS[p.currency] ?? ""} ${p.currency}`.replace("  ", " ");

/**
 * One profile in a list (board "Switch profile" and "Lock — Select profile"):
 * avatar, name, business and currency; the current one is tagged, the others
 * say they'll ask for a passcode.
 */
export function ProfileRow({ profile, current, onSelect }: { profile: Profile; current?: boolean; onSelect?: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={current}
      aria-current={current ? "true" : undefined}
      className={cn(
        "flex h-14 w-full items-center gap-3 border-b border-rule px-3 text-left pointer-coarse:h-16",
        current ? "cursor-default bg-wash" : "bg-paper hover:bg-wash/60 focus-visible:bg-wash/60 focus-visible:outline-none",
      )}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-caption font-semibold text-paper" aria-hidden>
        {initials(profile.name)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-control font-medium text-ink">{profile.name}</span>
        <span className="block truncate text-caption text-muted-foreground">{profileDetail(profile)}</span>
      </span>
      {current ? (
        <span className="inline-flex h-6 items-center gap-1 rounded-md bg-action-tint px-2 text-caption font-medium text-action">
          <AppIcon name="check" className="size-3.5" />
          Current
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 text-caption text-muted-foreground">
          <AppIcon name="lock" className="size-3.5" />
          <span className="hidden sm:inline">Passcode</span>
          <AppIcon name="chevron-right" />
        </span>
      )}
    </button>
  );
}

/** The list's last row: start a new profile. */
export function AddProfileRow({ onSelect }: { onSelect: () => void }) {
  return (
    <button type="button" onClick={onSelect} className="flex h-14 w-full items-center gap-3 bg-paper px-3 text-left hover:bg-wash/60 pointer-coarse:h-16">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-action-tint text-action" aria-hidden>
        <AppIcon name="plus" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-control font-medium text-action">Add a profile</span>
        <span className="block truncate text-caption text-muted-foreground">Its own passcode and records</span>
      </span>
    </button>
  );
}
