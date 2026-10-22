import { createApiClient } from "@simple-tax/registry";

export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3001/api";

export const api = createApiClient(API_URL);

export function fileUrl(filename: string): string {
  return `${API_URL}/files/${filename}`;
}
