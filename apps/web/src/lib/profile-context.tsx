import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getSession, type Profile } from "./auth";

/**
 * The signed-in profile, for display (identity block, currency). Read after
 * mount because the session is client-only memory; until then amounts
 * render in NGN so the SSR pass and first client render agree.
 */
const ProfileContext = createContext<Profile | null>(null);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  useEffect(() => setProfile(getSession()), []);
  return <ProfileContext.Provider value={profile}>{children}</ProfileContext.Provider>;
}

export const useProfile = () => useContext(ProfileContext);

export const useCurrency = () => useProfile()?.currency ?? "NGN";
