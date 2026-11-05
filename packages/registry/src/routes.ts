import { z } from "zod";
import {
  IncomeSchema,
  IncomeWithCostsSchema,
  ExpenseSchema,
  EmploymentSchema,
  AttachmentSchema,
  YearSummarySchema,
  ReceiptGroupSchema,
  ExpenseCategories,
  EmploymentTypes,
  ReliefSchema,
  ReliefTypes,
  ExportSchema,
  ProfileSchema,
  SessionProfileSchema,
  IncomeSourceSchema,
  SourceTypes,
} from "@simple-tax/core";

/**
 * One entry per REST route. Both sides import from here:
 *   - the NestJS controllers validate incoming params/query/body against these
 *   - the TanStack Start client builds requests and validates responses
 *
 * Multipart routes (record creation/update with receipts) carry their form
 * fields in `fields`; file parts are described by `files` but are binary and
 * never pass through zod.
 */

const yearParam = z.object({ year: z.coerce.number().int() });
const profileParam = z.object({ id: z.string().min(1) });
const ok = z.object({ ok: z.literal(true) });
const passcode = z.string().regex(/^\d{6}$/, "Passcode must be 6 digits.");
const backupPreview = z.object({
  createdAt: z.string(),
  profileName: z.string(),
  years: z.array(z.int()),
  counts: z.object({ income: z.int(), expenses: z.int(), salary: z.int(), reliefs: z.int(), receipts: z.int() }),
});

function reliefBody() {
  return z.object({
    taxYear: z.coerce.number().int(),
    type: z.enum(ReliefTypes),
    detail: z.string().trim().max(200).default(""),
    amountNaira: z.coerce.number().min(0),
    expenseId: z.coerce.number().int().positive().nullable().default(null),
  });
}
const idParam = z.object({ id: z.coerce.number().int().positive() });
const sourceId = z.coerce.number().int().positive();
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional().transform((v) => v || null);

function sourceBody() {
  return z.object({
    type: z.enum(SourceTypes),
    name: z.string().trim().min(1).max(80),
    employer: optionalText(80),
    businessName: optionalText(80),
    employmentType: z.enum(EmploymentTypes).nullable().optional().transform((v) => v ?? null),
    notes: optionalText(500),
  });
}
const payoutOption = IncomeSchema.pick({ id: true, date: true, client: true, grossAmount: true, taxYear: true, sourceId: true });

export type RouteDef = {
  method: "GET" | "POST" | "PUT" | "DELETE";
  /** Path relative to the API base URL, `:name` segments filled from `params`. */
  path: string;
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
  /** Form field schema for multipart routes. */
  fields?: z.ZodType;
  /** File part descriptor for multipart routes. */
  files?: { name: string; multiple: boolean };
  response: z.ZodType;
};

export const routes = {
  listYears: {
    method: "GET",
    path: "/years",
    response: z.object({ years: z.array(z.int()) }),
  },

  getSummary: {
    method: "GET",
    path: "/years/:year/summary",
    params: yearParam,
    response: YearSummarySchema,
  },

  // ---- income sources --------------------------------------------------------
  listSources: {
    method: "GET",
    path: "/sources",
    response: z.array(IncomeSourceSchema),
  },
  createSource: {
    method: "POST",
    path: "/sources",
    body: sourceBody(),
    response: IncomeSourceSchema,
  },
  updateSource: {
    method: "PUT",
    path: "/sources/:id",
    params: idParam,
    /** The type can't change once records point at the source. */
    body: sourceBody().omit({ type: true }).extend({ archived: z.boolean().optional() }),
    response: IncomeSourceSchema,
  },
  /** Only an empty source can be deleted; archive one that has records. */
  deleteSource: {
    method: "DELETE",
    path: "/sources/:id",
    params: idParam,
    response: ok,
  },

  // ---- income -------------------------------------------------------------
  getIncome: {
    method: "GET",
    path: "/income/:id",
    params: idParam,
    response: IncomeSchema,
  },
  listIncome: {
    method: "GET",
    path: "/years/:year/income",
    params: yearParam,
    response: z.array(IncomeWithCostsSchema),
  },
  createIncome: {
    method: "POST",
    path: "/income",
    fields: incomeFields(),
    files: { name: "files", multiple: true },
    response: IncomeSchema,
  },
  updateIncome: {
    method: "PUT",
    path: "/income/:id",
    params: idParam,
    fields: incomeFields(),
    files: { name: "files", multiple: true },
    response: IncomeSchema,
  },
  deleteIncome: {
    method: "DELETE",
    path: "/income/:id",
    params: idParam,
    response: z.object({ ok: z.literal(true) }),
  },

  /** Every income row across all years — links can point at other years' jobs. */
  allIncomes: {
    method: "GET",
    path: "/income",
    response: z.array(payoutOption),
  },

  // ---- expenses -----------------------------------------------------------
  getExpense: {
    method: "GET",
    path: "/expenses/:id",
    params: idParam,
    response: ExpenseSchema,
  },
  listExpenses: {
    method: "GET",
    path: "/years/:year/expenses",
    params: yearParam,
    response: z.array(ExpenseSchema),
  },
  createExpense: {
    method: "POST",
    path: "/expenses",
    fields: expenseFields(),
    files: { name: "files", multiple: true },
    response: ExpenseSchema,
  },
  updateExpense: {
    method: "PUT",
    path: "/expenses/:id",
    params: idParam,
    fields: expenseFields(),
    files: { name: "files", multiple: true },
    response: ExpenseSchema,
  },
  deleteExpense: {
    method: "DELETE",
    path: "/expenses/:id",
    params: idParam,
    response: z.object({ ok: z.literal(true) }),
  },

  // ---- salary ---------------------------------------------------------------
  getSalary: {
    method: "GET",
    path: "/salary/:id",
    params: idParam,
    response: EmploymentSchema,
  },
  listSalary: {
    method: "GET",
    path: "/years/:year/salary",
    params: yearParam,
    response: z.array(EmploymentSchema),
  },
  createSalary: {
    method: "POST",
    path: "/salary",
    fields: salaryFields(),
    files: { name: "files", multiple: true },
    response: EmploymentSchema,
  },
  updateSalary: {
    method: "PUT",
    path: "/salary/:id",
    params: idParam,
    fields: salaryFields(),
    files: { name: "files", multiple: true },
    response: EmploymentSchema,
  },
  deleteSalary: {
    method: "DELETE",
    path: "/salary/:id",
    params: idParam,
    response: z.object({ ok: z.literal(true) }),
  },

  // ---- reliefs --------------------------------------------------------------
  listReliefs: {
    method: "GET",
    path: "/years/:year/reliefs",
    params: yearParam,
    response: z.array(ReliefSchema),
  },
  createRelief: {
    method: "POST",
    path: "/reliefs",
    body: reliefBody(),
    response: ReliefSchema,
  },
  updateRelief: {
    method: "PUT",
    path: "/reliefs/:id",
    params: idParam,
    body: reliefBody(),
    response: ReliefSchema,
  },
  deleteRelief: {
    method: "DELETE",
    path: "/reliefs/:id",
    params: idParam,
    response: ok,
  },

  // ---- tax band review ----------------------------------------------------------
  saveTaxReview: {
    method: "PUT",
    path: "/years/:year/tax-review",
    params: yearParam,
    body: z.object({ reviewed: z.boolean() }),
    response: z.object({ taxYear: z.int(), reviewedAt: z.string().nullable() }),
  },

  // ---- attachments -----------------------------------------------------------
  listAttachments: {
    method: "GET",
    path: "/attachments",
    /** Exactly one of these ids must be present. */
    query: z.object({
      incomeId: z.coerce.number().int().positive().optional(),
      expenseId: z.coerce.number().int().positive().optional(),
      employmentId: z.coerce.number().int().positive().optional(),
    }).refine(
      (q) => [q.incomeId, q.expenseId, q.employmentId].filter((v) => v != null).length === 1,
      { message: "Pass exactly one of incomeId, expenseId or employmentId." },
    ),
    response: z.array(AttachmentSchema),
  },
  deleteAttachment: {
    method: "DELETE",
    path: "/attachments/:id",
    params: idParam,
    response: z.object({ ok: z.literal(true) }),
  },

  // ---- forms support --------------------------------------------------------
  listLinkOptions: {
    method: "GET",
    path: "/years/:year/link-options",
    params: yearParam,
    query: z.object({ keepLinkedId: z.coerce.number().int().positive().optional() }),
    response: z.array(payoutOption),
  },

  // ---- profiles & sessions (public: the lock screen runs before unlock) ---------
  listProfiles: {
    method: "GET",
    path: "/profiles",
    response: z.array(ProfileSchema),
  },
  createProfile: {
    method: "POST",
    path: "/profiles",
    body: z.object({
      name: z.string().trim().min(1).max(80),
      businessName: z.string().trim().max(80).optional().transform((v) => v || null),
      currency: z.enum(["NGN", "USD", "GBP", "EUR"]),
      passcode: passcode,
      hint: z.string().trim().max(120).optional().transform((v) => v || null),
      /** Shown to the user before saving; generated in the browser. */
      recoveryCode: z.string(),
    }),
    response: z.object({ sessionId: z.string(), profile: SessionProfileSchema }),
  },
  getHint: {
    method: "GET",
    path: "/profiles/:id/hint",
    params: profileParam,
    response: z.object({ hint: z.string().nullable() }),
  },
  unlock: {
    method: "POST",
    path: "/sessions",
    body: z.object({ profileId: z.string(), passcode: z.string() }),
    response: z.object({ sessionId: z.string(), profile: SessionProfileSchema }),
  },
  recover: {
    method: "POST",
    path: "/sessions/recover",
    body: z.object({ profileId: z.string(), recoveryCode: z.string(), newPasscode: passcode }),
    response: z.object({ sessionId: z.string(), profile: SessionProfileSchema }),
  },
  lock: {
    method: "POST",
    path: "/sessions/lock",
    response: ok,
  },
  getSession: {
    method: "GET",
    path: "/session",
    response: SessionProfileSchema,
  },

  // ---- signed-in profile settings ----------------------------------------------
  updateProfile: {
    method: "PUT",
    path: "/profile",
    body: z.object({
      name: z.string().trim().min(1).max(80).optional(),
      businessName: z.string().trim().max(80).nullable().optional(),
      currency: z.enum(["NGN", "USD", "GBP", "EUR"]).optional(),
      hint: z.string().trim().max(120).nullable().optional(),
      autoLockMinutes: z.union([z.literal(0), z.literal(1), z.literal(5), z.literal(10), z.literal(30)]).optional(),
    }),
    response: SessionProfileSchema,
  },
  changePasscode: {
    method: "POST",
    path: "/profile/passcode",
    body: z.object({ current: z.string(), next: passcode }),
    response: ok,
  },
  revealRecoveryCode: {
    method: "POST",
    path: "/profile/recovery-code",
    body: z.object({ passcode: z.string() }),
    response: z.object({ recoveryCode: z.string() }),
  },
  regenerateRecoveryCode: {
    method: "POST",
    path: "/profile/recovery-code/regenerate",
    body: z.object({ passcode: z.string() }),
    response: z.object({ recoveryCode: z.string() }),
  },
  resetRecords: {
    method: "POST",
    path: "/profile/reset",
    body: z.object({ passcode: z.string() }),
    response: ok,
  },
  deleteProfile: {
    method: "POST",
    path: "/profile/delete",
    body: z.object({ passcode: z.string(), name: z.string() }),
    response: ok,
  },
  storageUsage: {
    method: "GET",
    path: "/profile/storage",
    response: z.object({ bytes: z.int(), records: z.int(), files: z.int() }),
  },

  // ---- backup & restore ------------------------------------------------------------
  previewBackup: {
    method: "POST",
    path: "/backup/preview",
    /** Only for another profile's backup: its passcode or recovery code. */
    fields: z.object({ secret: z.string().optional() }),
    files: { name: "files", multiple: false },
    response: backupPreview,
  },
  restoreBackup: {
    method: "POST",
    path: "/backup/restore",
    fields: z.object({ passcode: z.string(), secret: z.string().optional() }),
    files: { name: "files", multiple: false },
    response: backupPreview,
  },

  // ---- exports ----------------------------------------------------------------------
  listExports: {
    method: "GET",
    path: "/exports",
    response: z.array(ExportSchema),
  },
  createExport: {
    method: "POST",
    path: "/exports",
    body: z.object({
      years: z.array(z.int()).min(1).max(20),
      includeReceipts: z.boolean(),
      /** Omitted or null: every source. */
      sourceIds: z.array(z.int().positive()).min(1).nullable().optional().transform((v) => v ?? null),
    }),
    response: ExportSchema,
  },
  retryExport: {
    method: "POST",
    path: "/exports/:id/retry",
    params: idParam,
    response: ExportSchema,
  },
  deleteExport: {
    method: "DELETE",
    path: "/exports/:id",
    params: idParam,
    response: ok,
  },

  // ---- export -----------------------------------------------------------------
  listReceiptGroups: {
    method: "GET",
    path: "/years/:year/receipts",
    params: yearParam,
    response: z.array(ReceiptGroupSchema),
  },
} as const satisfies Record<string, RouteDef>;

function incomeFields() {
  return z.object({
    sourceId,
    date: z.iso.date(),
    client: z.string().min(1),
    description: z.string().optional().transform((v) => v?.trim() || null),
    grossAmountNaira: z.coerce.number().min(0),
    whtDeductedNaira: z.coerce.number().min(0).default(0),
  });
}

function expenseFields() {
  return z.object({
    sourceId,
    date: z.iso.date(),
    description: z.string().trim().min(1),
    vendor: z.string().optional().transform((v) => v?.trim() || null),
    amountNaira: z.coerce.number().min(0),
    category: z.enum(ExpenseCategories).default("other"),
    incomeId: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().positive().nullable()),
  });
}

function salaryFields() {
  return z.object({
    sourceId,
    taxYear: z.coerce.number().int(),
    periodLabel: z.string().min(1),
    grossPayNaira: z.coerce.number().min(0),
    payeDeductedNaira: z.coerce.number().min(0).default(0),
    pensionNaira: z.coerce.number().min(0).default(0),
    nhfNaira: z.coerce.number().min(0).default(0),
    nhisNaira: z.coerce.number().min(0).default(0),
    notes: z.string().optional().transform((v) => v?.trim() || null),
  });
}

export type Routes = typeof routes;

/** Field schemas for multipart routes, keyed like `routes`. */
export const routeFieldSchemas = {
  createIncome: routes.createIncome.fields,
  updateIncome: routes.updateIncome.fields,
  createExpense: routes.createExpense.fields,
  updateExpense: routes.updateExpense.fields,
  createSalary: routes.createSalary.fields,
  updateSalary: routes.updateSalary.fields,
} as const;

export function routeDef<K extends keyof Routes>(key: K): Routes[K] {
  return routes[key];
}
