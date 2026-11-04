import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { SessionProfile } from "@simple-tax/core";
import { api } from "@/api";
import { getSessionProfile, onSessionChange, setSessionProfile } from "./session";

/**
 * The signed-in profile (identity block, currency, auto-lock). Comes from
 * the in-memory session; `refresh` re-reads it from the API after Settings
 * changes it.
 */
type Ctx = { profile: SessionProfile | null; refresh: () => Promise<void> };
const ProfileContext = createContext<Ctx>({ profile: null, refresh: async () => {} });

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<SessionProfile | null>(null);
  useEffect(() => {
    setProfile(getSessionProfile());
    return onSessionChange(() => setProfile(getSessionProfile()));
  }, []);
  const refresh = useCallback(async () => {
    setSessionProfile(await api.call("getSession"));
  }, []);
  return <ProfileContext.Provider value={{ profile, refresh }}>{children}</ProfileContext.Provider>;
}

export const useProfile = () => useContext(ProfileContext).profile;

export const useRefreshProfile = () => useContext(ProfileContext).refresh;

export const useCurrency = () => useProfile()?.currency ?? "NGN";
