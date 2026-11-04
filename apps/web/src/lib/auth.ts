/**
 * Access flows (F23–F28) against the API (docs/flows-and-ui.md §3). The API
 * holds the unwrapped data key in memory per session; this module only
 * keeps the session id, in memory.
 */
import { ApiError } from "@simple-tax/registry";
import type { Profile, SessionProfile } from "@simple-tax/core";
import { api, API_URL } from "@/api";
import { getSessionId, getSessionProfile, setSession } from "./session";

export type { Profile, SessionProfile };

export const listProfiles = () => api.call("listProfiles");

export const getHint = async (profileId: string) => (await api.call("getHint", { params: { id: profileId } })).hint;

export async function createProfile(input: { name: string; businessName?: string; currency: string; passcode: string; hint?: string; recoveryCode: string }) {
  const res = await api.call("createProfile", { body: input as never });
  setSession(res.sessionId, res.profile);
  return res.profile;
}

export type UnlockResult = { ok: true } | { ok: false; message: string; attemptsLeft: number; retryAfterMs: number };

function failure(err: unknown): UnlockResult {
  if (err instanceof ApiError && err.status === 403) {
    return {
      ok: false,
      message: err.message,
      attemptsLeft: Number(err.body.attemptsLeft ?? 0),
      retryAfterMs: Number(err.body.retryAfterMs ?? 0),
    };
  }
  throw err;
}

export async function unlock(profileId: string, passcode: string): Promise<UnlockResult> {
  try {
    const res = await api.call("unlock", { body: { profileId, passcode } });
    setSession(res.sessionId, res.profile);
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}

export async function recover(profileId: string, recoveryCode: string, newPasscode: string): Promise<UnlockResult> {
  try {
    const res = await api.call("recover", { body: { profileId, recoveryCode, newPasscode } });
    setSession(res.sessionId, res.profile);
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}

export const isUnlocked = () => getSessionId() !== null;
export const getSession = getSessionProfile;

/** Lock now / sign out: the API drops the data key; we forget the session. */
export async function lock() {
  const had = getSessionId();
  setSession(null, null);
  if (had) {
    await fetch(`${API_URL}/sessions/lock`, { method: "POST", headers: { "x-session-id": had } }).catch(() => {});
  }
}

/** Browser-side recovery code (crypto.getRandomValues), shown before the profile exists. */
export function generateRecoveryCode(): string {
  const alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // no 0/O/1/I/L
  const chars: string[] = [];
  while (chars.length < 25) {
    const b = crypto.getRandomValues(new Uint8Array(1))[0]!;
    if (b < 248) chars.push(alphabet[b % alphabet.length]!); // uniform
  }
  return [0, 5, 10, 15, 20].map((i) => chars.slice(i, i + 5).join("")).join("-");
}
