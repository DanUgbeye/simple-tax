import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getSession, type Profile } from "./auth";

/**
 * The signed-in profile, for display (identity block, currency). Read after
 * mount because the session is client-only memory; until then amounts
 * render in NGN so the SSR pass and first client render agree.
 */
type Ctx = { profile: Profile | null; refresh: () => void };
const ProfileContext = createContext<Ctx>({ profile: null, refresh: () => {} });

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const refresh = useCallback(() => setProfile(getSession()), []);
  useEffect(refresh, [refresh]);
  return <ProfileContext.Provider value={{ profile, refresh }}>{children}</ProfileContext.Provider>;
}

export const useProfile = () => useContext(ProfileContext).profile;

/** Re-reads the profile after Settings changes it. */
export const useRefreshProfile = () => useContext(ProfileContext).refresh;

export const useCurrency = () => useProfile()?.currency ?? "NGN";
