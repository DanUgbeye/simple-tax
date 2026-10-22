import { sqliteTable, integer, text, index } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

/**
 * All money is stored as INTEGER kobo. 1 naira = 100 kobo.
 * Dates are ISO "YYYY-MM-DD" strings; the Nigerian tax year is the calendar
 * year, so `taxYear` is always derivable from the first 4 characters.
 */

/** Salary. One row per payslip (or one per year if you'd rather enter it annually). */
export const employment = sqliteTable(
  "employment",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    taxYear: integer("tax_year").notNull(),
    employer: text("employer").notNull(),
    periodLabel: text("period_label").notNull(), // "Jan 2026", or "FY2026"
    grossPay: integer("gross_pay").notNull(),
    payeDeducted: integer("paye_deducted").notNull().default(0),
    pension: integer("pension").notNull().default(0),
    nhf: integer("nhf").notNull().default(0),
    nhis: integer("nhis").notNull().default(0),
    notes: text("notes"),
    createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  },
  (t) => [index("employment_year_idx").on(t.taxYear)],
);

/** Side income. Always recorded GROSS — what actually hit your account. */
export const income = sqliteTable(
  "income",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date").notNull(),
    taxYear: integer("tax_year").notNull(),
    client: text("client").notNull(),
    description: text("description"),
    grossAmount: integer("gross_amount").notNull(),
    whtDeducted: integer("wht_deducted").notNull().default(0), // withholding tax already taken by the client
    createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  },
  (t) => [index("income_year_idx").on(t.taxYear)],
);

/**
 * Expenses. The `incomeId` link is the important bit:
 *   linked   -> cost of sale, nets directly against that specific job
 *   unlinked -> general business overhead, still deductible
 */
export const expenses = sqliteTable(
  "expenses",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date").notNull(),
    taxYear: integer("tax_year").notNull(),
    vendor: text("vendor").notNull(),
    description: text("description"),
    amount: integer("amount").notNull(),
    category: text("category").notNull().default("other"),
    incomeId: integer("income_id").references(() => income.id, { onDelete: "set null" }),
    createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  },
  (t) => [index("expenses_year_idx").on(t.taxYear), index("expenses_income_idx").on(t.incomeId)],
);

/** Receipts. Everything is normalised to an image on upload. */
export const attachments = sqliteTable(
  "attachments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    filename: text("filename").notNull(), // on disk, under data/uploads
    originalName: text("original_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    pageNumber: integer("page_number").notNull().default(1), // >1 for multi-page PDFs
    incomeId: integer("income_id").references(() => income.id, { onDelete: "cascade" }),
    expenseId: integer("expense_id").references(() => expenses.id, { onDelete: "cascade" }),
    employmentId: integer("employment_id").references(() => employment.id, { onDelete: "cascade" }),
    createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  },
  (t) => [index("att_income_idx").on(t.incomeId), index("att_expense_idx").on(t.expenseId)],
);

/** Per-year inputs that aren't transactions (rent, life assurance premiums). */
export const yearSettings = sqliteTable("year_settings", {
  taxYear: integer("tax_year").primaryKey(),
  annualRent: integer("annual_rent").notNull().default(0),
  lifeAssurance: integer("life_assurance").notNull().default(0),
});

export type IncomeRow = typeof income.$inferSelect;
export type ExpenseRow = typeof expenses.$inferSelect;
export type EmploymentRow = typeof employment.$inferSelect;
export type AttachmentRow = typeof attachments.$inferSelect;
export type YearSettingsRow = typeof yearSettings.$inferSelect;
