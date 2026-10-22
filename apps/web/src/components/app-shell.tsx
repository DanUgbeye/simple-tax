import { useEffect, useState, type ReactNode } from "react";
import { Link, useMatches, useNavigate } from "@tanstack/react-router";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AppIcon } from "./app-icon";
import { getSession, lock, type Profile } from "@/lib/auth";

/**
 * AppShell — sidenav layout (D1): fixed 240px sidebar on desktop, Sheet on
 * mobile (via the sidebar primitive's collapsible="offcanvas" default).
 */
const NAV = [
  { to: "/", label: "Overview", icon: "layout-grid" },
  { to: "/income", label: "Side income", icon: "arrow-up-right" },
  { to: "/expenses", label: "Expenses", icon: "arrow-down-right" },
  { to: "/salary", label: "Salary", icon: "briefcase" },
  // TODO: /settings currently hosts Reliefs; split into /reliefs + /settings.
  { to: "/settings", label: "Reliefs", icon: "shield-check" },
] as const;

function useIsActive(to: string): boolean {
  const matches = useMatches();
  const pathname = matches.at(-1)?.pathname ?? "/";
  return to === "/" ? pathname === "/" : pathname.startsWith(to);
}

function Brand() {
  return (
    <Link to="/" className="flex items-baseline text-[17px] font-bold tracking-tight text-ink">
      SimpleTax<span className="text-action">.</span>
    </Link>
  );
}

function IdentityFooter() {
  const navigate = useNavigate();
  // Loaded after mount: the stub session is client-only memory state.
  const [profile, setProfile] = useState<Profile | null>(null);
  useEffect(() => setProfile(getSession()), []);

  return (
    <div className="flex items-center gap-2.5 p-3">
      <Avatar className="size-9">
        <AvatarFallback className="bg-ink text-xs font-semibold text-paper">
          {(profile?.name ?? "?")
            .split(" ")
            .map((w) => w[0])
            .slice(0, 2)
            .join("")
            .toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-[13px] font-medium text-ink">{profile?.name ?? "…"}</p>
        <p className="truncate text-[11px] text-muted-foreground">
          {profile?.businessName ?? "Personal"}
        </p>
      </div>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-muted-foreground"
            onClick={() => {
              lock();
              navigate({ to: "/lock" });
            }}
          >
            <AppIcon name="lock" />
            <span className="sr-only">Lock now</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent>Lock now</TooltipContent>
      </Tooltip>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader className="p-0">
          <div className="flex h-16 items-center px-6">
            <Brand />
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu className="gap-1">
                {NAV.map((item) => (
                  <NavItem key={item.to} {...item} />
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter className="p-0">
          <Separator />
          <IdentityFooter />
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <div className="flex h-12 items-center gap-2 border-b border-rule px-4 md:hidden print:hidden">
          <SidebarTrigger />
          <Brand />
        </div>
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}

function NavItem({ to, label, icon }: { to: string; label: string; icon: string }) {
  const active = useIsActive(to);
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={active} tooltip={label}>
        <Link to={to}>
          <AppIcon name={icon} className="!size-[18px]" />
          <span className={active ? "font-medium" : undefined}>{label}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
