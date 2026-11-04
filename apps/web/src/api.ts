import { createApiClient } from "@simple-tax/registry";
import { getSessionId, setSession } from "./lib/session";

export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3001";

export const api = createApiClient(API_URL, {
  getSessionId,
  // The API restarted or the session expired: drop it and go to the lock screen.
  onLocked: () => {
    setSession(null, null);
    if (typeof window !== "undefined" && window.location.pathname !== "/lock") window.location.assign("/lock");
  },
});

/** A receipt page. <img> can't send headers, so the session id rides in the URL. */
export function fileUrl(filename: string): string {
  return `${API_URL}/files/${encodeURIComponent(filename)}?s=${encodeURIComponent(getSessionId() ?? "")}`;
}

export function exportFileUrl(id: number): string {
  return `${API_URL}/exports/${id}/file?s=${encodeURIComponent(getSessionId() ?? "")}`;
}

export function backupUrl(): string {
  return `${API_URL}/backup?s=${encodeURIComponent(getSessionId() ?? "")}`;
}
