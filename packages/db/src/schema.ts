import { sqliteTable, integer, text, blob, index, primaryKey } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

/**
 * Multi-profile, local-only storage (docs/flows-and-ui.md §3).
 *
 * Every record belongs to a profile (`user_id`). Structural fields that lists
 * and queries need (ids, dates, tax years, links) stay plaintext. Everything
 * sensitive — names, notes, amounts — lives in `payload`: AES-256-GCM
 * ciphertext of a JSON object, encrypted with the profile's data key (DEK).
 * Receipt files on disk are encrypted with the same key.
 *
 * All money inside payloads is INTEGER kobo (minor units). Dates are ISO
 * "YYYY-MM-DD"; the tax year is the calendar year of the date.
 */

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  businessName: text("business_name"),
  currency: text("currency").notNull().default("NGN"),
  passcodeSalt: blob("passcode_salt", { mode: "buffer" }).notNull(),
  passcodeHash: blob("passcode_hash", { mode: "buffer" }).notNull(),
  dekSalt: blob("dek_salt", { mode: "buffer" }).notNull(),
  dekWrappedByPasscode: blob("dek_wrapped_by_passcode", { mode: "buffer" }).notNull(),
  recoverySalt: blob("recovery_salt", { mode: "buffer" }).notNull(),
  dekWrappedByRecovery: blob("dek_wrapped_by_recovery", { mode: "buffer" }).notNull(),
  /** The recovery code itself, encrypted with the DEK, so it can be revealed after a passcode check. */
  recoveryCodeEnc: text("recovery_code_enc").notNull(),
  /** Plaintext by design (D5): shown on the lock screen only when asked for. */
  hint: text("hint"),
  /** Minutes of inactivity before the web app locks; 0 = never. */
  autoLockMinutes: integer("auto_lock_minutes").notNull().default(10),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  updatedAt: text("updated_at").notNull().default(sql`(datetime('now'))`),
});

const owner = () => text("user_id").notNull().references(() => users.id, { onDelete: "cascade" });
const created = () => text("created_at").notNull().default(sql`(datetime('now'))`);

/**
 * Income sources (docs/flows-and-ui.md §9): a job or a freelance business.
 * Payload: name, employer (salaried), businessName (freelance), employmentType (salaried), notes.
 */
export const incomeSources = sqliteTable(
  "income_sources",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: owner(),
    type: text("type", { enum: ["salaried", "freelance"] }).notNull(),
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
    payload: text("payload").notNull(),
    createdAt: created(),
  },
  (t) => [index("sources_user_idx").on(t.userId)],
);

/**
 * Every payslip, payout and expense belongs to one source. Null only for rows
 * written before sources existed; they are assigned when their profile next
 * unlocks (RecordsService.ensureSources), since the employer names that decide
 * the grouping are inside the encrypted payloads.
 */
const source = () => integer("source_id").references(() => incomeSources.id);

/** Salary. Payload: employer, periodLabel, employmentType, grossPay, payeDeducted, pension, nhf, nhis, notes. */
export const employment = sqliteTable(
  "employment",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: owner(),
    sourceId: source(),
    taxYear: integer("tax_year").notNull(),
    payload: text("payload").notNull(),
    createdAt: created(),
  },
  (t) => [index("employment_user_year_idx").on(t.userId, t.taxYear)],
);

/** Side income, always GROSS. Payload: client, description, grossAmount, whtDeducted. */
export const income = sqliteTable(
  "income",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: owner(),
    sourceId: source(),
    date: text("date").notNull(),
    taxYear: integer("tax_year").notNull(),
    payload: text("payload").notNull(),
    createdAt: created(),
  },
  (t) => [index("income_user_year_idx").on(t.userId, t.taxYear)],
);

/**
 * Expenses. `incomeId` linked = cost of that job; unlinked = overhead.
 * Payload: description, vendor, amount, category.
 */
export const expenses = sqliteTable(
  "expenses",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: owner(),
    sourceId: source(),
    date: text("date").notNull(),
    taxYear: integer("tax_year").notNull(),
    incomeId: integer("income_id").references(() => income.id, { onDelete: "set null" }),
    payload: text("payload").notNull(),
    createdAt: created(),
  },
  (t) => [index("expenses_user_year_idx").on(t.userId, t.taxYear), index("expenses_income_idx").on(t.incomeId)],
);

/** Reliefs claimed for a year. Payload: type, detail, amount. Optional link to the expense that proves it. */
export const reliefs = sqliteTable(
  "reliefs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: owner(),
    taxYear: integer("tax_year").notNull(),
    expenseId: integer("expense_id").references(() => expenses.id, { onDelete: "set null" }),
    payload: text("payload").notNull(),
    createdAt: created(),
  },
  (t) => [index("reliefs_user_year_idx").on(t.userId, t.taxYear)],
);

/** Receipts: one encrypted JPEG per page on disk. Payload: originalName. */
export const attachments = sqliteTable(
  "attachments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: owner(),
    filename: text("filename").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    pageNumber: integer("page_number").notNull().default(1),
    incomeId: integer("income_id").references(() => income.id, { onDelete: "cascade" }),
    expenseId: integer("expense_id").references(() => expenses.id, { onDelete: "cascade" }),
    employmentId: integer("employment_id").references(() => employment.id, { onDelete: "cascade" }),
    payload: text("payload").notNull(),
    createdAt: created(),
  },
  (t) => [
    index("att_user_idx").on(t.userId),
    index("att_income_idx").on(t.incomeId),
    index("att_expense_idx").on(t.expenseId),
    index("att_employment_idx").on(t.employmentId),
  ],
);

/** Generated PDF reports. The file on disk is encrypted with the DEK. */
export const exports = sqliteTable(
  "exports",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: owner(),
    /** JSON array of tax years. */
    years: text("years").notNull(),
    includeReceipts: integer("include_receipts", { mode: "boolean" }).notNull().default(true),
    /** JSON array of income source ids; null = every source. */
    sourceIds: text("source_ids"),
    status: text("status", { enum: ["generating", "ready", "failed"] }).notNull().default("generating"),
    filename: text("filename"),
    sizeBytes: integer("size_bytes"),
    error: text("error"),
    createdAt: created(),
  },
  (t) => [index("exports_user_idx").on(t.userId)],
);

/** The profile confirmed it checked a year's tax bands against official guidance. */
export const taxReviews = sqliteTable(
  "tax_reviews",
  {
    userId: owner(),
    taxYear: integer("tax_year").notNull(),
    reviewedAt: text("reviewed_at").notNull().default(sql`(datetime('now'))`),
  },
  (t) => [primaryKey({ columns: [t.userId, t.taxYear] })],
);

export type UserRow = typeof users.$inferSelect;
export type IncomeSourceRow = typeof incomeSources.$inferSelect;
export type IncomeRow = typeof income.$inferSelect;
export type ExpenseRow = typeof expenses.$inferSelect;
export type EmploymentRow = typeof employment.$inferSelect;
export type ReliefRow = typeof reliefs.$inferSelect;
export type AttachmentRow = typeof attachments.$inferSelect;
export type ExportRow = typeof exports.$inferSelect;
