import type { Income } from "@simple-tax/core";

/** Re-sends a payout's current values (used to attach more receipts). */
export function incomeFields(p: Income) {
  return {
    date: p.date,
    client: p.client,
    description: p.description ?? "",
    grossAmountNaira: String(p.grossAmount / 100),
    whtDeductedNaira: String(p.whtDeducted / 100),
  };
}

export const PAGE_SIZE = 10;

export function paginate<T>(rows: T[], page: number) {
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(Math.max(1, page), pages);
  return { pages, current, rows: rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE) };
}
