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

// ---- profile settings (Settings screen, board row 09) ----------------------
// Same stub caveat as above: these become API calls in the access backend.

function updateStored(profileId: string, change: (p: StoredProfile) => void): boolean {
  const profiles = loadProfiles();
  const p = profiles.find((x) => x.id === profileId);
  if (!p) return false;
  change(p);
  saveProfiles(profiles);
  return true;
}

export function updateProfile(profileId: string, input: { name?: string; businessName?: string | null; currency?: string }): boolean {
  return updateStored(profileId, (p) => {
    if (input.name !== undefined) p.name = input.name;
    if (input.businessName !== undefined) p.businessName = input.businessName || undefined;
    if (input.currency !== undefined) p.currency = input.currency;
  });
}

export function setHint(profileId: string, hint: string): boolean {
  return updateStored(profileId, (p) => {
    p.hint = hint.trim() || undefined;
  });
}

function checkPasscode(profileId: string, passcode: string): StoredProfile | null {
  const p = loadProfiles().find((x) => x.id === profileId);
  return p && p.passcode === passcode ? p : null;
}

export function changePasscode(profileId: string, current: string, next: string): boolean {
  if (!checkPasscode(profileId, current)) return false;
  return updateStored(profileId, (p) => {
    p.passcode = next;
  });
}

/** Returns the recovery code only after a passcode check. */
export function revealRecoveryCode(profileId: string, passcode: string): string | null {
  return checkPasscode(profileId, passcode)?.recoveryCode ?? null;
}

/** Replaces the recovery code; the previous one stops working. */
export function regenerateRecoveryCode(profileId: string, passcode: string): string | null {
  if (!checkPasscode(profileId, passcode)) return null;
  const code = generateRecoveryCode();
  updateStored(profileId, (p) => {
    p.recoveryCode = code;
  });
  return code;
}

export function deleteProfile(profileId: string, passcode: string): boolean {
  if (!checkPasscode(profileId, passcode)) return false;
  saveProfiles(loadProfiles().filter((p) => p.id !== profileId));
  if (activeProfileId === profileId) activeProfileId = null;
  return true;
}

/** Minutes of inactivity before locking; 0 = never. Default 10. */
export function getAutoLockMinutes(profileId: string): number {
  try {
    const v = localStorage.getItem(`simple-tax.autolock.${profileId}`);
    return v === null ? 10 : Number(v);
  } catch {
    return 10;
  }
}

export function setAutoLockMinutes(profileId: string, minutes: number): void {
  try {
    localStorage.setItem(`simple-tax.autolock.${profileId}`, String(minutes));
  } catch {
    // storage unavailable: falls back to the default
  }
}
