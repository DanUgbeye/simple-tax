import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { isUnlocked, listProfiles } from "@/lib/auth";

/**
 * Pathless layout wrapping every signed-in screen in the shell.
 * Guard: no profiles → /setup; locked → /lock (flows F23/F24/F27).
 * Client-only: the session exists only in browser memory, so the server
 * render can't load records.
 */
export const Route = createFileRoute("/_app")({
  ssr: false,
  beforeLoad: async () => {
    if (isUnlocked()) return;
    const profiles = await listProfiles().catch(() => []);
    throw redirect({ to: profiles.length === 0 ? "/setup" : "/lock" });
  },
  component: AppLayout,
});

function AppLayout() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
