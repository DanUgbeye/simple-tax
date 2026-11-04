import { clearSelectedYear } from "./year";
import type { SessionProfile } from "@simple-tax/core";

/**
 * The unlocked session lives in this module's memory only — never in
 * localStorage — so closing or reloading the app always lands on /lock (D4).
 */
let sessionId: string | null = null;
let profile: SessionProfile | null = null;
const listeners = new Set<() => void>();

export const getSessionId = () => sessionId;
export const getSessionProfile = () => profile;

export function setSession(id: string | null, p: SessionProfile | null) {
  // A different profile (or a lock) starts from its latest year again.
  if (p?.id !== profile?.id) clearSelectedYear();
  sessionId = id;
  profile = p;
  listeners.forEach((l) => l());
}

export function setSessionProfile(p: SessionProfile) {
  profile = p;
  listeners.forEach((l) => l());
}

export function onSessionChange(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
