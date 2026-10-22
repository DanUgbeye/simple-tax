import { z } from "zod";
import {
  IncomeSchema,
  IncomeWithCostsSchema,
  ExpenseSchema,
  EmploymentSchema,
  AttachmentSchema,
  YearSettingsSchema,
  YearSummarySchema,
  ReceiptGroupSchema,
  ExpenseCategories,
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
const idParam = z.object({ id: z.coerce.number().int().positive() });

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
    response: z.array(IncomeSchema.pick({ id: true, date: true, client: true, grossAmount: true, taxYear: true })),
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
  getSettings: {
    method: "GET",
    path: "/years/:year/settings",
    params: yearParam,
    response: YearSettingsSchema,
  },
  saveSettings: {
    method: "PUT",
    path: "/years/:year/settings",
    params: yearParam,
    body: z.object({
      annualRentNaira: z.coerce.number().min(0),
      lifeAssuranceNaira: z.coerce.number().min(0),
    }),
    response: YearSettingsSchema,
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
    response: z.array(IncomeSchema.pick({ id: true, date: true, client: true, grossAmount: true, taxYear: true })),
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
    date: z.iso.date(),
    client: z.string().min(1),
    description: z.string().optional().transform((v) => v?.trim() || null),
    grossAmountNaira: z.coerce.number().min(0),
    whtDeductedNaira: z.coerce.number().min(0).default(0),
  });
}

function expenseFields() {
  return z.object({
    date: z.iso.date(),
    vendor: z.string().min(1),
    description: z.string().optional().transform((v) => v?.trim() || null),
    amountNaira: z.coerce.number().min(0),
    category: z.enum(ExpenseCategories).default("other"),
    incomeId: z.coerce.number().int().positive().nullable().default(null),
  });
}

function salaryFields() {
  return z.object({
    taxYear: z.coerce.number().int(),
    employer: z.string().min(1),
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
