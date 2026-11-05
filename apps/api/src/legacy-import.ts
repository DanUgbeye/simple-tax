import fs from "node:fs/promises";
import path from "node:path";
import { rawSqlite } from "@simple-tax/db";
import { DATA_DIR, UPLOAD_DIR } from "./config";
import type { RecordsService } from "./records.service";
import type { Session } from "./sessions";

/**
 * Migration 0001 renamed the single-user tables to legacy_*. The first
 * profile created inherits those records: each row is re-written encrypted
 * under the profile's key, receipts are re-encrypted on disk, and the
 * plaintext originals are removed. A pre-migration backup lives in
 * data/backups/ (taken by hand before the upgrade).
 */

type LegacyIncome = { id: number; date: string; client: string; description: string | null; gross_amount: number; wht_deducted: number };
type LegacyExpense = { id: number; date: string; vendor: string; description: string | null; amount: number; category: string; income_id: number | null };
type LegacyEmployment = {
  id: number; tax_year: number; employer: string; period_label: string; gross_pay: number;
  paye_deducted: number; pension: number; nhf: number; nhis: number; notes: string | null;
};
type LegacyAttachment = { id: number; filename: string; original_name: string; page_number: number; income_id: number | null; expense_id: number | null; employment_id: number | null };
type LegacySettings = { tax_year: number; annual_rent: number; life_assurance: number };

const TABLES = ["legacy_attachments", "legacy_expenses", "legacy_employment", "legacy_income", "legacy_year_settings"];

export async function importLegacyRecords(records: RecordsService, s: Session) {
  const db = rawSqlite(DATA_DIR);
  const exists = (t: string) => Boolean(db.prepare("select 1 from sqlite_master where type='table' and name=?").get(t));
  if (!exists("legacy_income")) return { imported: false };

  const all = <T>(t: string) => (exists(t) ? (db.prepare(`select * from ${t}`).all() as T[]) : []);
  const incomes = all<LegacyIncome>("legacy_income");
  const expenses = all<LegacyExpense>("legacy_expenses");
  const jobs = all<LegacyEmployment>("legacy_employment");
  const files = all<LegacyAttachment>("legacy_attachments");
  const settings = all<LegacySettings>("legacy_year_settings");

  const incomeIds = new Map<number, number>();
  const expenseIds = new Map<number, number>();
  const jobIds = new Map<number, number>();

  const pick = records.sourcePicker(s);
  db.transaction(() => {
    for (const r of incomes) {
      incomeIds.set(r.id, records.saveIncome(s, { sourceId: pick.side(), date: r.date, client: r.client, description: r.description, grossAmount: r.gross_amount, whtDeducted: r.wht_deducted }).id);
    }
    for (const r of expenses) {
      expenseIds.set(r.id, records.saveExpense(s, {
        sourceId: pick.side(),
        date: r.date,
        description: r.description || r.vendor,
        vendor: r.description ? r.vendor : null,
        amount: r.amount,
        category: r.category,
        incomeId: r.income_id != null ? (incomeIds.get(r.income_id) ?? null) : null,
      }).id);
    }
    for (const r of jobs) {
      jobIds.set(r.id, records.saveEmployment(s, {
        sourceId: pick.salaried(r.employer, "full-time"), taxYear: r.tax_year, periodLabel: r.period_label,
        grossPay: r.gross_pay, payeDeducted: r.paye_deducted, pension: r.pension, nhf: r.nhf, nhis: r.nhis, notes: r.notes,
      }).id);
    }
    for (const r of settings) {
      if (r.annual_rent > 0) records.saveRelief(s, { taxYear: r.tax_year, type: "rent", detail: "Annual rent paid", amount: r.annual_rent, expenseId: null });
      if (r.life_assurance > 0) records.saveRelief(s, { taxYear: r.tax_year, type: "life_assurance", detail: "Premiums paid", amount: r.life_assurance, expenseId: null });
    }
  })();

  for (const f of files) {
    const src = path.join(UPLOAD_DIR, f.filename);
    const jpeg = await fs.readFile(src).catch(() => null);
    if (!jpeg) continue; // file already missing; nothing to carry over
    await records.storeAttachment(s, jpeg, {
      originalName: f.original_name,
      pageNumber: f.page_number,
      incomeId: f.income_id != null ? incomeIds.get(f.income_id) : null,
      expenseId: f.expense_id != null ? expenseIds.get(f.expense_id) : null,
      employmentId: f.employment_id != null ? jobIds.get(f.employment_id) : null,
    });
  }

  db.transaction(() => {
    for (const t of TABLES) if (exists(t)) db.prepare(`drop table ${t}`).run();
  })();
  for (const f of files) await fs.unlink(path.join(UPLOAD_DIR, f.filename)).catch(() => {});
  return { imported: true, counts: { income: incomes.length, expenses: expenses.length, salary: jobs.length, receipts: files.length } };
}
