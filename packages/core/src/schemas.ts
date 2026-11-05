import { z } from "zod";

/**
 * Entity schemas for everything that crosses the API boundary. Money is an
 * integer number of kobo; dates are "YYYY-MM-DD" strings.
 */

const kobo = z.int().nonnegative();
const isoDate = z.iso.date();

export const EmploymentTypes = ["full-time", "part-time", "contract", "other"] as const;

export const SourceTypes = ["salaried", "freelance"] as const;
export type SourceType = (typeof SourceTypes)[number];

/** A job (salaried) or a freelance business / side hustle (docs/flows-and-ui.md §9). */
export const IncomeSourceSchema = z.object({
  id: z.int().positive(),
  type: z.enum(SourceTypes),
  name: z.string(),
  /** Salaried: who pays the salary. */
  employer: z.string().nullable(),
  /** Freelance: the trading name, if any. */
  businessName: z.string().nullable(),
  employmentType: z.enum(EmploymentTypes).nullable(),
  notes: z.string().nullable(),
  archived: z.boolean(),
});

export const EmploymentSchema = z.object({
  id: z.int().positive(),
  taxYear: z.int(),
  sourceId: z.int().positive(),
  employer: z.string(),
  periodLabel: z.string(),
  employmentType: z.enum(EmploymentTypes),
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
  sourceId: z.int().positive(),
  client: z.string(),
  description: z.string().nullable(),
  grossAmount: kobo,
  whtDeducted: kobo,
});

export const ExpenseSchema = z.object({
  id: z.int().positive(),
  date: isoDate,
  taxYear: z.int(),
  sourceId: z.int().positive(),
  /** What the cost was for (required on the board's form). */
  description: z.string(),
  /** Who was paid · optional. */
  vendor: z.string().nullable(),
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

/**
 * Reliefs the profile claims for a year. Pension/NHF/NHIS on payslips are
 * counted automatically; these rows are on top of that.
 *   rent              amount = annual rent paid (relief = rate × rent, capped)
 *   life_assurance    premiums paid
 *   pension/nhf/nhis  contributions not already on a payslip
 *   mortgage_interest interest on a loan for an owner-occupied home
 */
export const ReliefTypes = ["rent", "life_assurance", "pension", "nhf", "nhis", "mortgage_interest"] as const;
export type ReliefType = (typeof ReliefTypes)[number];

export const ReliefSchema = z.object({
  id: z.int().positive(),
  taxYear: z.int(),
  type: z.enum(ReliefTypes),
  detail: z.string(),
  amount: kobo,
  expenseId: z.int().positive().nullable(),
});

export const ExportSchema = z.object({
  id: z.int().positive(),
  createdAt: z.string(),
  years: z.array(z.int()),
  /** Null = every source. */
  sourceIds: z.array(z.int()).nullable(),
  includeReceipts: z.boolean(),
  status: z.enum(["generating", "ready", "failed"]),
  sizeBytes: z.int().nullable(),
  error: z.string().nullable(),
});

export const ProfileSchema = z.object({
  id: z.string(),
  name: z.string(),
  businessName: z.string().nullable(),
  currency: z.string(),
  hasHint: z.boolean(),
});

export const SessionProfileSchema = ProfileSchema.extend({
  autoLockMinutes: z.int(),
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
  otherReliefs: kobo,
  totalReliefs: kobo,

  taxableIncome: kobo,
  bandCharges: z.array(BandChargeZod),
  taxDue: kobo,

  taxAlreadyPaid: kobo,
  balance: z.number().int(),
  effectiveRate: z.number(),
});

/**
 * One source's year. `contribution` is what it adds to income before reliefs
 * (salaried: gross; freelance: profit floored at zero). Tax is computed once on
 * all income and split by contribution; credits stay with their source.
 */
export const SourceSummarySchema = IncomeSourceSchema.extend({
  gross: kobo,
  /** Every expense of the source dated in the year. */
  costs: kobo,
  /** The part of `costs` that reduces tax (freelance only). */
  deductibleCosts: kobo,
  net: z.number().int(),
  contribution: kobo,
  /** PAYE (salaried) or WHT (freelance) already withheld. */
  credits: kobo,
  taxShare: kobo,
  /** contribution ÷ all contributions, 0–1. */
  share: z.number(),
  records: z.int(),
});

export const YearSummarySchema = z.object({
  taxYear: z.int(),
  incomes: z.array(IncomeWithCostsSchema),
  expenses: z.array(ExpenseSchema),
  salary: z.array(EmploymentSchema),
  reliefs: z.array(ReliefSchema),
  /** When this profile confirmed the year's bands; null if never. */
  taxReviewedAt: z.string().nullable(),
  linkedExpensesTotal: kobo,
  overheadExpensesTotal: kobo,
  sources: z.array(SourceSummarySchema),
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

export type IncomeSource = z.infer<typeof IncomeSourceSchema>;
export type SourceSummary = z.infer<typeof SourceSummarySchema>;
export type Employment = z.infer<typeof EmploymentSchema>;
export type Income = z.infer<typeof IncomeSchema>;
export type Expense = z.infer<typeof ExpenseSchema>;
export type Attachment = z.infer<typeof AttachmentSchema>;
export type Relief = z.infer<typeof ReliefSchema>;
export type ExportRecord = z.infer<typeof ExportSchema>;
export type Profile = z.infer<typeof ProfileSchema>;
export type SessionProfile = z.infer<typeof SessionProfileSchema>;
export type IncomeWithCosts = z.infer<typeof IncomeWithCostsSchema>;
export type TaxResultDto = z.infer<typeof TaxResultSchema>;
export type YearSummary = z.infer<typeof YearSummarySchema>;
export type ReceiptGroup = z.infer<typeof ReceiptGroupSchema>;
