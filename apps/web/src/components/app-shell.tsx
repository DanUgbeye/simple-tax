import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useMatches, useNavigate } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AppIcon } from "./app-icon";
import { Logo, LogoMark } from "./logo";
import { lock } from "@/lib/auth";
import { ProfileProvider, useProfile } from "@/lib/profile-context";
import { SwitchProfileDialog } from "./switch-profile-dialog";

/**
 * AppShell (board rows 03–09):
 *  - ≥1024px: 240px wash sidebar — logo, MENU label, nav, identity footer.
 *  - 768–1023px: 64px icon rail.
 *  - <768px: 56px header (menu + logo) and a 296px nav sheet.
 */
const NAV = [
  { to: "/", label: "Overview", icon: "layout-dashboard" },
  { to: "/income", label: "Income", icon: "banknote" },
  { to: "/expenses", label: "Expenses", icon: "receipt" },
  { to: "/reliefs", label: "Reliefs", icon: "shield-check" },
  { to: "/exports", label: "Exports", icon: "download" },
  { to: "/settings", label: "Settings", icon: "settings" },
] as const;

function useIsActive(to: string): boolean {
  const matches = useMatches();
  const pathname = matches.at(-1)?.pathname ?? "/";
  if (to === "/") return pathname === "/";
  // Sources, payouts and payslips all live under Income.
  if (to === "/income") return ["/income", "/sources", "/salary"].some((p) => pathname.startsWith(p));
  return pathname.startsWith(to);
}

function initials(name?: string) {
  return (name ?? "?")
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function useSignOut() {
  const navigate = useNavigate();
  return useCallback(() => {
    void lock().then(() => navigate({ to: "/lock" }));
  }, [navigate]);
}

function Avatar({ size = 32 }: { size?: number }) {
  const profile = useProfile();
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full bg-ink font-semibold text-paper"
      style={{ width: size, height: size, fontSize: size <= 28 ? 10 : 11 }}
      aria-hidden
    >
      {initials(profile?.name)}
    </span>
  );
}

function NavItem({ to, label, icon, onNavigate }: { to: string; label: string; icon: string; onNavigate?: () => void }) {
  const active = useIsActive(to);
  return (
    <Link
      to={to}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex h-10 items-center gap-2 rounded-md px-2.5 text-control font-medium transition-colors",
        active ? "bg-paper text-action" : "text-muted-foreground hover:bg-paper/70 hover:text-ink",
      )}
    >
      {active && <span className="absolute left-0 h-4 w-[3px] rounded-full bg-action" aria-hidden />}
      <AppIcon name={icon} />
      {label}
    </Link>
  );
}

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-0.5 px-2.5 py-0.5">
      <p className="label-mono px-2.5 pb-2">Menu</p>
      {NAV.map((item) => (
        <NavItem key={item.to} {...item} onNavigate={onNavigate} />
      ))}
    </nav>
  );
}

function Identity() {
  const profile = useProfile();
  const signOut = useSignOut();
  const [switching, setSwitching] = useState(false);
  return (
    <div className="flex items-center gap-1 border-t border-rule p-2">
      <button
        type="button"
        onClick={() => setSwitching(true)}
        aria-label={`Switch profile · signed in as ${profile?.name ?? ""}`}
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md p-1 text-left hover:bg-paper"
      >
        <Avatar />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-caption font-medium text-ink">{profile?.name ?? "…"}</span>
          <span className="block truncate text-[11px] text-muted-foreground">{profile?.businessName ?? "Personal"}</span>
        </span>
        <AppIcon name="chevrons-up-down" className="size-3.5 text-muted-foreground" />
      </button>
      <SwitchProfileDialog open={switching} onOpenChange={setSwitching} />
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={signOut}
            className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-paper hover:text-ink"
          >
            <AppIcon name="log-out" />
            <span className="sr-only">Sign out</span>
          </button>
        </TooltipTrigger>
        <TooltipContent>Sign out</TooltipContent>
      </Tooltip>
    </div>
  );
}

function FullSidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col bg-wash">
      <div className="px-4 pt-4 pb-3">
        <Logo />
      </div>
      <SidebarNav onNavigate={onNavigate} />
      <div className="flex-1" />
      <Identity />
    </div>
  );
}

function RailItem({ to, label, icon }: { to: string; label: string; icon: string }) {
  const active = useIsActive(to);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          to={to}
          aria-current={active ? "page" : undefined}
          className={cn(
            "relative flex size-10 items-center justify-center rounded-md transition-colors",
            active ? "bg-paper text-action" : "text-muted-foreground hover:bg-paper/70 hover:text-ink",
          )}
        >
          {active && <span className="absolute left-0 h-4 w-[3px] rounded-full bg-action" aria-hidden />}
          <AppIcon name={icon} />
          <span className="sr-only">{label}</span>
        </Link>
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

function IconRail() {
  const signOut = useSignOut();
  const [switching, setSwitching] = useState(false);
  return (
    <div className="flex h-full flex-col items-center gap-2 bg-wash py-3">
      <Link to="/" aria-label="SimpleTax home">
        <LogoMark />
      </Link>
      <nav className="flex flex-col gap-0.5">
        {NAV.map((item) => (
          <RailItem key={item.to} {...item} />
        ))}
      </nav>
      <div className="flex-1" />
      <Tooltip>
        <TooltipTrigger asChild>
          <button type="button" onClick={() => setSwitching(true)} className="flex size-10 items-center justify-center rounded-md hover:bg-paper">
            <Avatar size={28} />
            <span className="sr-only">Switch profile</span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">Switch profile</TooltipContent>
      </Tooltip>
      <SwitchProfileDialog open={switching} onOpenChange={setSwitching} />
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={signOut}
            className="flex size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-paper hover:text-ink"
          >
            <AppIcon name="log-out" />
            <span className="sr-only">Sign out</span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">Sign out</TooltipContent>
      </Tooltip>
    </div>
  );
}

/** Locks after the profile's chosen minutes without input (Settings › Automatic locking). */
function IdleLock() {
  const profile = useProfile();
  const signOut = useSignOut();
  useEffect(() => {
    const minutes = profile?.autoLockMinutes ?? 0;
    if (!minutes) return;
    let timer = window.setTimeout(signOut, minutes * 60_000);
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(signOut, minutes * 60_000);
    };
    const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [profile, signOut]);
  return null;
}

export function AppShell({ children }: { children: ReactNode }) {
  const [sheetOpen, setSheetOpen] = useState(false);
  return (
    <ProfileProvider>
      <IdleLock />
      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen shrink-0 border-r border-rule md:block md:w-16 lg:w-60 print:hidden">
          <div className="h-full lg:hidden">
            <IconRail />
          </div>
          <div className="hidden h-full lg:block">
            <FullSidebar />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-14 items-center gap-3 border-b border-rule px-4 md:hidden print:hidden">
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="-ml-2.5 flex size-11 items-center justify-center rounded-md text-ink hover:bg-wash"
            >
              <AppIcon name="menu" className="size-5" />
              <span className="sr-only">Open menu</span>
            </button>
            <Logo />
          </header>
          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetContent side="left" className="w-[296px] gap-0 border-rule bg-wash p-0 sm:max-w-[296px]">
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <SheetDescription className="sr-only">Move between sections</SheetDescription>
              <FullSidebar onNavigate={() => setSheetOpen(false)} />
            </SheetContent>
          </Sheet>

          <main className="flex min-w-0 flex-1 flex-col gap-[18px] px-4 pt-4 pb-5 md:gap-5 md:px-6 md:py-5 lg:gap-6 lg:px-8 lg:py-6 print:p-0">
            {children}
          </main>
        </div>
      </div>
    </ProfileProvider>
  );
}
