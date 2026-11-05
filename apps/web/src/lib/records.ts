import type { Employment, Expense, Income } from "@simple-tax/core";

/** Re-sends a payout's current values (used to attach more receipts). */
export function incomeFields(p: Income) {
  return {
    sourceId: String(p.sourceId),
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

export type PayoutOption = { id: number; date: string; client: string; grossAmount: number; taxYear: number; sourceId: number };

/** Re-sends an expense's current values (used to attach more receipts). */
export function expenseFields(e: Expense) {
  return {
    sourceId: String(e.sourceId),
    date: e.date,
    vendor: e.vendor ?? "",
    description: e.description ?? "",
    amountNaira: String(e.amount / 100),
    category: e.category,
    ...(e.incomeId != null ? { incomeId: String(e.incomeId) } : {}),
  };
}

export const CATEGORY_LABEL: Record<string, string> = {
  subcontractor: "Subcontractor",
  materials: "Materials",
  software: "Software",
  equipment: "Equipment",
  travel: "Travel",
  "internet & phone": "Internet & phone",
  "professional fees": "Professional fees",
  "bank charges": "Bank charges",
  other: "Other",
};

/** Re-sends a payslip's current values (used to attach more proof). */
export function salaryFields(s: Employment) {
  return {
    sourceId: String(s.sourceId),
    taxYear: String(s.taxYear),
    periodLabel: s.periodLabel,
    grossPayNaira: String(s.grossPay / 100),
    payeDeductedNaira: String(s.payeDeducted / 100),
    pensionNaira: String(s.pension / 100),
    nhfNaira: String(s.nhf / 100),
    nhisNaira: String(s.nhis / 100),
    notes: s.notes ?? "",
  };
}

export const payslipNet = (s: Employment) => s.grossPay - s.payeDeducted;

export const EMPLOYMENT_TYPE_LABEL: Record<string, string> = {
  "full-time": "Full-time",
  "part-time": "Part-time",
  contract: "Contract",
  other: "Other",
};

export const SOURCE_TYPE_LABEL: Record<string, string> = { salaried: "Salaried", freelance: "Freelance" };
export const SOURCE_ICON: Record<string, string> = { salaried: "briefcase", freelance: "banknote" };
