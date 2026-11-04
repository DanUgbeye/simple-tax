/**
 * Local access control — flows F23–F28 in docs/flows-and-ui.md.
 *
 * STUB LAYER: profiles live in localStorage and passcodes are compared as
 * plain strings so every access flow is clickable today. The real
 * implementation (doc §3) moves this behind the API: `users` table, data key
 * wrapped with PBKDF2-derived keys, recovery codes, server-held sessions.
 * These signatures match that API 1:1 so the swap is mechanical.
 */

export type Profile = {
  id: string;
  name: string;
  businessName?: string;
  currency: string;
  hasHint: boolean;
};

export type ProfileInput = {
  name: string;
  businessName?: string;
  currency: string;
  passcode: string;
  hint?: string;
  /** A code already shown to the user; generated here when omitted. */
  recoveryCode?: string;
};

type StoredProfile = Omit<Profile, "hasHint"> & {
  passcode: string;
  hint?: string;
  recoveryCode: string;
};

const STORE_KEY = "simple-tax.profiles.v1";
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // no 0/O/1/I/L

function loadProfiles(): StoredProfile[] {
  if (typeof localStorage === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]") as StoredProfile[];
  } catch {
    return [];
  }
}

function saveProfiles(profiles: StoredProfile[]) {
  localStorage.setItem(STORE_KEY, JSON.stringify(profiles));
}

function toPublic(p: StoredProfile): Profile {
  return {
    id: p.id,
    name: p.name,
    businessName: p.businessName,
    currency: p.currency,
    hasHint: Boolean(p.hint),
  };
}

// Session lives in module memory only — a relaunch is always locked (D4).
let activeProfileId: string | null = null;

export function listProfiles(): Profile[] {
  return loadProfiles().map(toPublic);
}

export function hasProfiles(): boolean {
  return loadProfiles().length > 0;
}

export function createProfile(input: ProfileInput): { profile: Profile; recoveryCode: string } {
  const stored: StoredProfile = {
    id: crypto.randomUUID(),
    name: input.name,
    businessName: input.businessName || undefined,
    currency: input.currency,
    passcode: input.passcode,
    hint: input.hint || undefined,
    recoveryCode: input.recoveryCode ?? generateRecoveryCode(),
  };
  const profiles = loadProfiles();
  profiles.push(stored);
  saveProfiles(profiles);
  return { profile: toPublic(stored), recoveryCode: stored.recoveryCode };
}

export function unlock(profileId: string, passcode: string): boolean {
  const p = loadProfiles().find((x) => x.id === profileId);
  if (!p || p.passcode !== passcode) return false;
  activeProfileId = profileId;
  return true;
}

export function unlockWithRecovery(
  profileId: string,
  recoveryCode: string,
  newPasscode: string,
): boolean {
  const profiles = loadProfiles();
  const p = profiles.find((x) => x.id === profileId);
  if (!p || p.recoveryCode !== recoveryCode.trim().toUpperCase()) return false;
  p.passcode = newPasscode;
  saveProfiles(profiles);
  activeProfileId = profileId;
  return true;
}

export function getHint(profileId: string): string | null {
  return loadProfiles().find((x) => x.id === profileId)?.hint ?? null;
}

export function getSession(): Profile | null {
  if (!activeProfileId) return null;
  const p = loadProfiles().find((x) => x.id === activeProfileId);
  return p ? toPublic(p) : null;
}

export function lock(): void {
  activeProfileId = null;
}

export function generateRecoveryCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(25));
  const chars = [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]);
  return [0, 5, 10, 15, 20].map((i) => chars.slice(i, i + 5).join("")).join("-");
}
