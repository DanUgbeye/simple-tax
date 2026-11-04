import { ApiError } from "@simple-tax/registry";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-09-24" → "24 Sep" */
export function shortDate(iso: string) {
  const [, m, d] = iso.split("-");
  return `${d} ${MONTHS[Number(m) - 1]}`;
}

/** "2026-09-24" → "24 Sep 2026" */
export function longDate(iso: string) {
  return `${shortDate(iso)} ${iso.slice(0, 4)}`;
}

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

export function errorMessage(err: unknown) {
  return err instanceof ApiError ? err.message : err instanceof Error ? err.message : String(err);
}

/**
 * Reads a form's text fields. Amount fields have thousands separators
 * stripped so "600,000.00" is accepted.
 */
export function formFields(form: HTMLFormElement, amountFields: string[] = []) {
  const fields: Record<string, string> = {};
  for (const [key, value] of new FormData(form).entries()) {
    if (typeof value !== "string" || key in fields) continue;
    fields[key] = amountFields.includes(key) ? value.replace(/[,\s]/g, "") : value;
  }
  return fields;
}

/** A stored UTC timestamp, shown in local time: "04 Nov 2026 · 17:34". */
export function localDateTime(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
