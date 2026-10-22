import { useEffect } from "react";
import {
  createFileRoute,
  Outlet,
  redirect,
  useNavigate,
} from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { getSession, hasProfiles } from "@/lib/auth";

/**
 * Pathless layout wrapping every signed-in screen in the sidenav shell.
 * Guard: no profiles → /setup; locked session → /lock (flows F23/F24/F27).
 * beforeLoad covers client navigations; the mount effect covers hard reloads
 * of a deep URL, where the SSR pass can't see the client-local auth state.
 */
export const Route = createFileRoute("/_app")({
  beforeLoad: () => {
    if (typeof window === "undefined") return;
    if (!hasProfiles()) throw redirect({ to: "/setup" });
    if (!getSession()) throw redirect({ to: "/lock" });
  },
  component: AppLayout,
});

function AppLayout() {
  const navigate = useNavigate();
  useEffect(() => {
    if (!hasProfiles()) {
      navigate({ to: "/setup", replace: true });
      return;
    }
    if (!getSession()) navigate({ to: "/lock", replace: true });
  }, [navigate]);
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
