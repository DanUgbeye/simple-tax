import { z } from "zod";

/**
 * Entity schemas for everything that crosses the API boundary. Money is an
 * integer number of kobo; dates are "YYYY-MM-DD" strings.
 */

const kobo = z.int().nonnegative();
const isoDate = z.iso.date();

export const EmploymentSchema = z.object({
  id: z.int().positive(),
  taxYear: z.int(),
  employer: z.string(),
  periodLabel: z.string(),
  grossPay: kobo,
  payeDeducted: kobo,
  pension: kobo,
  nhf: kobo,
  nhis: kobo,
  notes: z.string().nullable(),
});

export const IncomeSchema = z.object({
  id: z.int().positive(),
  date: isoDate,
  taxYear: z.int(),
  client: z.string(),
  description: z.string().nullable(),
  grossAmount: kobo,
  whtDeducted: kobo,
});

export const ExpenseSchema = z.object({
  id: z.int().positive(),
  date: isoDate,
  taxYear: z.int(),
  vendor: z.string(),
  description: z.string().nullable(),
  amount: kobo,
  category: z.string(),
  /** Linked job (cost of sale) or null for a general overhead. */
  incomeId: z.int().positive().nullable(),
});

export const AttachmentSchema = z.object({
  id: z.int().positive(),
  filename: z.string(),
  originalName: z.string(),
  pageNumber: z.int(),
  sizeBytes: z.int(),
});

export const YearSettingsSchema = z.object({
  taxYear: z.int(),
  annualRent: kobo,
  lifeAssurance: kobo,
});

/** An income row enriched with its costs, whatever year those costs fall in. */
export const IncomeWithCostsSchema = IncomeSchema.extend({
  linkedExpenses: z.array(ExpenseSchema),
  linkedTotal: kobo,
  linkedTotalThisYear: kobo,
  crossYearExpenseIds: z.array(z.int()),
  net: z.number().int(),
  attachmentCount: z.number().int(),
});

export type BandChargeSchema = z.infer<typeof BandChargeZod>;
export const BandChargeZod = z.object({
  label: z.string(),
  rate: z.number(),
  amountInBand: z.number().int(),
  tax: z.number().int(),
});

export const TaxResultSchema = z.object({
  taxYear: z.int(),
  regime: z.string(),
  verified: z.boolean(),
  lastVerified: z.string().nullable(),
  configMissing: z.boolean(),

  employmentGross: kobo,
  sideIncomeGross: kobo,
  totalDeductibleExpenses: kobo,
  sideIncomeProfit: kobo,
  totalIncome: kobo,

  statutoryDeductions: kobo,
  rentRelief: kobo,
  totalReliefs: kobo,

  taxableIncome: kobo,
  bandCharges: z.array(BandChargeZod),
  taxDue: kobo,

  taxAlreadyPaid: kobo,
  balance: z.number().int(),
  effectiveRate: z.number(),
});

export const YearSummarySchema = z.object({
  taxYear: z.int(),
  incomes: z.array(IncomeWithCostsSchema),
  expenses: z.array(ExpenseSchema),
  salary: z.array(EmploymentSchema),
  settings: YearSettingsSchema,
  linkedExpensesTotal: kobo,
  overheadExpensesTotal: kobo,
  tax: TaxResultSchema,
});

export const ReceiptGroupSchema = z.object({
  heading: z.string(),
  subheading: z.string(),
  images: z.array(
    AttachmentSchema.pick({ id: true, originalName: true }).extend({
      filename: z.string(),
      pageNumber: z.number().int(),
    }),
  ),
});

export const ExpenseCategories = [
  "subcontractor", "materials", "software", "equipment",
  "travel", "internet & phone", "professional fees", "bank charges", "other",
] as const;

export type Employment = z.infer<typeof EmploymentSchema>;
export type Income = z.infer<typeof IncomeSchema>;
export type Expense = z.infer<typeof ExpenseSchema>;
export type Attachment = z.infer<typeof AttachmentSchema>;
export type YearSettings = z.infer<typeof YearSettingsSchema>;
export type IncomeWithCosts = z.infer<typeof IncomeWithCostsSchema>;
export type TaxResultDto = z.infer<typeof TaxResultSchema>;
export type YearSummary = z.infer<typeof YearSummarySchema>;
export type ReceiptGroup = z.infer<typeof ReceiptGroupSchema>;
