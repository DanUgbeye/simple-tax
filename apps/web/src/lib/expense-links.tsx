import type { Expense } from "@simple-tax/core";
import type { PayoutOption } from "./records";

export function linkLabel(e: Expense, payouts: PayoutOption[]): { text: string; cross: boolean; payout?: PayoutOption } {
  if (e.incomeId == null) return { text: "Unlinked overhead", cross: false };
  const p = payouts.find((x) => x.id === e.incomeId);
  if (!p) return { text: "Linked payout missing", cross: false };
  return { text: p.client, cross: p.taxYear !== e.taxYear, payout: p };
}

/** "Deducted in YYYY" chip for costs paid in a different year than their payout. */
export function DeductedChip({ year }: { year: number }) {
  return (
    <span className="inline-flex items-center rounded-md border border-rule bg-action-tint px-2 py-[3px] text-caption font-medium whitespace-nowrap text-action">
      Deducted in {year}
    </span>
  );
}

export function expenseDeleteCopy(e: Expense, payouts: PayoutOption[]) {
  const l = linkLabel(e, payouts);
  return `${e.description ?? e.vendor} and its receipts will be removed.${l.payout ? ` ${l.payout.client} remains; linked costs and net kept update.` : ""} Cannot undo.`;
}
