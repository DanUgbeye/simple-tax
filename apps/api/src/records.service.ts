import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import {
  createDb, type Db,
  income as incomeTable, expenses as expenseTable, employment as employmentTable,
  attachments as attachmentTable, reliefs as reliefTable, taxReviews as taxReviewTable,
  incomeSources as sourceTable, users,
  type AttachmentRow,
} from "@simple-tax/db";
import { allocate, computeTax, type TaxResult, type ReliefType, type SourceType } from "@simple-tax/core";
import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import path from "node:path";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import sharp from "sharp";
import { DATA_DIR, UPLOAD_DIR } from "./config";
import { decryptJson, encryptJson, open, seal } from "./crypto";
import type { Session } from "./sessions";

/*
 * Every method takes the unlocked Session: rows are filtered by its profile,
 * and payloads are encrypted/decrypted with its data key. Nothing here can
 * read another profile's records.
 */

export type IncomeData = { client: string; description: string | null; grossAmount: number; whtDeducted: number };
export type ExpenseData = { description: string; vendor: string | null; amount: number; category: string };
export type EmploymentData = {
  employer: string; periodLabel: string; employmentType: "full-time" | "part-time" | "contract" | "other";
  grossPay: number; payeDeducted: number; pension: number; nhf: number; nhis: number; notes: string | null;
};
export type ReliefData = { type: ReliefType; detail: string; amount: number };
export type SourceData = {
  name: string; employer: string | null; businessName: string | null;
  employmentType: EmploymentData["employmentType"] | null; notes: string | null;
};
export type AttachmentData = { originalName: string };

export type SourceDto = { id: number; type: SourceType; archived: boolean } & SourceData;
export type IncomeDto = { id: number; date: string; taxYear: number; sourceId: number } & IncomeData;
export type ExpenseDto = { id: number; date: string; taxYear: number; sourceId: number; incomeId: number | null } & ExpenseData;
export type EmploymentDto = { id: number; taxYear: number; sourceId: number } & EmploymentData;
export type ReliefDto = { id: number; taxYear: number; expenseId: number | null } & ReliefData;

type Owner = { incomeId: number } | { expenseId: number } | { employmentId: number };

const byDateDesc = <T extends { date: string; id: number }>(a: T, b: T) => b.date.localeCompare(a.date) || b.id - a.id;

@Injectable()
export class RecordsService {
  readonly db: Db = createDb(DATA_DIR);

  // ---- payload helpers ------------------------------------------------------

  seal<T>(s: Session, table: string, data: T): string {
    return encryptJson(s.dek, data, table);
  }

  private open<T>(s: Session, table: string, payload: string): T {
    return decryptJson<T>(s.dek, payload, table);
  }

  // ---- income ---------------------------------------------------------------

  incomeList(s: Session, taxYear?: number): IncomeDto[] {
    const where = taxYear == null ? eq(incomeTable.userId, s.userId) : and(eq(incomeTable.userId, s.userId), eq(incomeTable.taxYear, taxYear));
    return this.db.select().from(incomeTable).where(where).all()
      .map((r) => ({ id: r.id, date: r.date, taxYear: r.taxYear, sourceId: r.sourceId!, ...this.open<IncomeData>(s, "income", r.payload) }))
      .sort(byDateDesc);
  }

  income(s: Session, id: number): IncomeDto {
    const r = this.db.select().from(incomeTable).where(and(eq(incomeTable.id, id), eq(incomeTable.userId, s.userId))).get();
    if (!r) throw new NotFoundException(`Payout ${id} not found`);
    return { id: r.id, date: r.date, taxYear: r.taxYear, sourceId: r.sourceId!, ...this.open<IncomeData>(s, "income", r.payload) };
  }

  /** Moving a payout to another source takes its linked expenses with it. */
  saveIncome(s: Session, data: { date: string; sourceId: number } & IncomeData, id?: number): IncomeDto {
    this.requireSource(s, data.sourceId, "freelance");
    const values = {
      userId: s.userId, sourceId: data.sourceId, date: data.date, taxYear: Number(data.date.slice(0, 4)),
      payload: this.seal(s, "income", pick(data, ["client", "description", "grossAmount", "whtDeducted"])),
    };
    if (id == null) return this.income(s, this.db.insert(incomeTable).values(values).returning().get().id);
    this.income(s, id);
    this.db.transaction((tx) => {
      tx.update(incomeTable).set(values).where(and(eq(incomeTable.id, id), eq(incomeTable.userId, s.userId))).run();
      tx.update(expenseTable).set({ sourceId: data.sourceId }).where(and(eq(expenseTable.incomeId, id), eq(expenseTable.userId, s.userId))).run();
    });
    return this.income(s, id);
  }

  async deleteIncome(s: Session, id: number) {
    this.income(s, id);
    await this.purgeAttachmentsOf(s, { incomeId: id });
    this.db.delete(incomeTable).where(and(eq(incomeTable.id, id), eq(incomeTable.userId, s.userId))).run();
  }

  /**
   * Linked costs are NOT filtered by their own tax year: if you're paid in
   * December and pay the subcontractor in January, the cost still belongs to
   * this job — it's just deducted in the following year.
   */
  incomeWithCosts(s: Session, taxYear: number) {
    const rows = this.incomeList(s, taxYear);
    const ids = rows.map((r) => r.id);
    const linked = ids.length === 0 ? [] : this.expenseRows(s, inArray(expenseTable.incomeId, ids));
    const counts = this.attachmentCounts(s, "incomeId");
    return rows.map((r) => {
      const mine = linked.filter((e) => e.incomeId === r.id);
      const linkedTotal = mine.reduce((n, e) => n + e.amount, 0);
      return {
        ...r,
        linkedExpenses: mine,
        linkedTotal,
        linkedTotalThisYear: mine.filter((e) => e.taxYear === r.taxYear).reduce((n, e) => n + e.amount, 0),
        crossYearExpenseIds: mine.filter((e) => e.taxYear !== r.taxYear).map((e) => e.id),
        net: r.grossAmount - linkedTotal,
        attachmentCount: counts.get(r.id) ?? 0,
      };
    });
  }

  // ---- expenses -------------------------------------------------------------

  private expenseRows(s: Session, extra?: ReturnType<typeof eq>): ExpenseDto[] {
    const where = extra ? and(eq(expenseTable.userId, s.userId), extra) : eq(expenseTable.userId, s.userId);
    return this.db.select().from(expenseTable).where(where).all()
      .map((r) => ({ id: r.id, date: r.date, taxYear: r.taxYear, sourceId: r.sourceId!, incomeId: r.incomeId, ...this.open<ExpenseData>(s, "expenses", r.payload) }))
      .sort(byDateDesc);
  }

  expenseList(s: Session, taxYear?: number): ExpenseDto[] {
    return this.expenseRows(s, taxYear == null ? undefined : eq(expenseTable.taxYear, taxYear));
  }

  expense(s: Session, id: number): ExpenseDto {
    const r = this.expenseRows(s, eq(expenseTable.id, id))[0];
    if (!r) throw new NotFoundException(`Expense ${id} not found`);
    return r;
  }

  saveExpense(s: Session, data: { date: string; sourceId: number; incomeId: number | null } & ExpenseData, id?: number): ExpenseDto {
    this.requireSource(s, data.sourceId);
    // A linked payout must be this profile's, in the same source.
    if (data.incomeId != null && this.income(s, data.incomeId).sourceId !== data.sourceId) {
      throw new BadRequestException("The linked payout belongs to another income source.");
    }
    const values = {
      userId: s.userId, sourceId: data.sourceId, date: data.date, taxYear: Number(data.date.slice(0, 4)), incomeId: data.incomeId,
      payload: this.seal(s, "expenses", pick(data, ["description", "vendor", "amount", "category"])),
    };
    if (id == null) return this.expense(s, this.db.insert(expenseTable).values(values).returning().get().id);
    this.expense(s, id);
    this.db.update(expenseTable).set(values).where(and(eq(expenseTable.id, id), eq(expenseTable.userId, s.userId))).run();
    return this.expense(s, id);
  }

  async deleteExpense(s: Session, id: number) {
    this.expense(s, id);
    await this.purgeAttachmentsOf(s, { expenseId: id });
    this.db.delete(expenseTable).where(and(eq(expenseTable.id, id), eq(expenseTable.userId, s.userId))).run();
  }

  // ---- salary ---------------------------------------------------------------

  /** Employer and employment type are read from the payslip's source, so renaming a job renames its payslips. */
  employmentList(s: Session, taxYear?: number): EmploymentDto[] {
    const where = taxYear == null ? eq(employmentTable.userId, s.userId) : and(eq(employmentTable.userId, s.userId), eq(employmentTable.taxYear, taxYear));
    const sources = new Map(this.sourceList(s).map((x) => [x.id, x]));
    return this.db.select().from(employmentTable).where(where).all()
      .map((r) => this.employmentDto(s, r, sources))
      .sort((a, b) => a.id - b.id);
  }

  employment(s: Session, id: number): EmploymentDto {
    const r = this.db.select().from(employmentTable).where(and(eq(employmentTable.id, id), eq(employmentTable.userId, s.userId))).get();
    if (!r) throw new NotFoundException(`Payslip ${id} not found`);
    return this.employmentDto(s, r, new Map(this.sourceList(s).map((x) => [x.id, x])));
  }

  private employmentDto(s: Session, r: typeof employmentTable.$inferSelect, sources: Map<number, SourceDto>): EmploymentDto {
    const d = withEmploymentDefaults(this.open<EmploymentData>(s, "employment", r.payload));
    const src = r.sourceId != null ? sources.get(r.sourceId) : undefined;
    return {
      id: r.id, taxYear: r.taxYear, sourceId: r.sourceId!, ...d,
      employer: src ? (src.employer ?? src.name) : d.employer,
      employmentType: src?.employmentType ?? d.employmentType,
    };
  }

  saveEmployment(s: Session, data: { taxYear: number; sourceId: number } & Omit<EmploymentData, "employer" | "employmentType">, id?: number): EmploymentDto {
    const src = this.requireSource(s, data.sourceId, "salaried");
    const full: EmploymentData = { ...data, employer: src.employer ?? src.name, employmentType: src.employmentType ?? "full-time" };
    const values = {
      userId: s.userId, sourceId: data.sourceId, taxYear: data.taxYear,
      payload: this.seal(s, "employment", pick(full, ["employer", "periodLabel", "employmentType", "grossPay", "payeDeducted", "pension", "nhf", "nhis", "notes"])),
    };
    if (id == null) return this.employment(s, this.db.insert(employmentTable).values(values).returning().get().id);
    this.employment(s, id);
    this.db.update(employmentTable).set(values).where(and(eq(employmentTable.id, id), eq(employmentTable.userId, s.userId))).run();
    return this.employment(s, id);
  }

  async deleteEmployment(s: Session, id: number) {
    this.employment(s, id);
    await this.purgeAttachmentsOf(s, { employmentId: id });
    this.db.delete(employmentTable).where(and(eq(employmentTable.id, id), eq(employmentTable.userId, s.userId))).run();
  }

  // ---- income sources -----------------------------------------------------------

  sourceList(s: Session): SourceDto[] {
    return this.db.select().from(sourceTable).where(eq(sourceTable.userId, s.userId)).all()
      .map((r) => ({ id: r.id, type: r.type, archived: r.archived, ...this.open<SourceData>(s, "income_sources", r.payload) }))
      .sort((a, b) => a.id - b.id);
  }

  source(s: Session, id: number): SourceDto {
    const r = this.sourceList(s).find((x) => x.id === id);
    if (!r) throw new NotFoundException(`Income source ${id} not found`);
    return r;
  }

  /** The source a record is being saved into: this profile's, and of the right type. */
  private requireSource(s: Session, id: number, type?: SourceType): SourceDto {
    const src = this.source(s, id);
    if (type && src.type !== type) {
      throw new BadRequestException(type === "salaried" ? "Payslips belong to a salaried income source." : "Payouts belong to a freelance income source.");
    }
    return src;
  }

  saveSource(s: Session, data: { type?: SourceType; archived?: boolean } & SourceData, id?: number): SourceDto {
    const type = id == null ? data.type! : this.source(s, id).type;
    const payload = this.seal<SourceData>(s, "income_sources", {
      name: data.name,
      employer: type === "salaried" ? data.employer : null,
      businessName: type === "freelance" ? data.businessName : null,
      employmentType: type === "salaried" ? (data.employmentType ?? "full-time") : null,
      notes: data.notes,
    });
    if (id == null) return this.source(s, this.db.insert(sourceTable).values({ userId: s.userId, type, payload, archived: data.archived ?? false }).returning().get().id);
    const set = data.archived == null ? { payload } : { payload, archived: data.archived };
    this.db.update(sourceTable).set(set).where(and(eq(sourceTable.id, id), eq(sourceTable.userId, s.userId))).run();
    return this.source(s, id);
  }

  sourceRecordCount(s: Session, id: number): number {
    return [incomeTable, expenseTable, employmentTable].reduce(
      (n, t) => n + this.db.select({ id: t.id }).from(t).where(and(eq(t.userId, s.userId), eq(t.sourceId, id))).all().length,
      0,
    );
  }

  deleteSource(s: Session, id: number) {
    this.source(s, id);
    if (this.sourceRecordCount(s, id) > 0) throw new ConflictException("This income source still has records. Archive it instead, or move its records first.");
    this.db.delete(sourceTable).where(and(eq(sourceTable.id, id), eq(sourceTable.userId, s.userId))).run();
  }

  /**
   * Gives every payslip, payout and expense written before sources existed a
   * source (spec §9 migration): one salaried source per employer, and one
   * freelance "Side income" for all payouts and for expenses not linked to
   * one. Runs at unlock; does nothing once every row has a source.
   */
  ensureSources(s: Session) {
    const orphans = <T extends typeof incomeTable | typeof expenseTable | typeof employmentTable>(t: T) =>
      this.db.select().from(t).where(and(eq(t.userId, s.userId), isNull(t.sourceId))).all() as T["$inferSelect"][];
    const jobs = orphans(employmentTable);
    const payouts = orphans(incomeTable);
    const costs = orphans(expenseTable);
    if (!jobs.length && !payouts.length && !costs.length) return;

    const pick = this.sourcePicker(s);
    this.db.transaction((tx) => {
      for (const j of jobs) {
        const d = withEmploymentDefaults(this.open<EmploymentData>(s, "employment", j.payload));
        tx.update(employmentTable).set({ sourceId: pick.salaried(d.employer, d.employmentType) }).where(eq(employmentTable.id, j.id)).run();
      }
      for (const p of payouts) tx.update(incomeTable).set({ sourceId: pick.side() }).where(eq(incomeTable.id, p.id)).run();
      const payoutSource = new Map(tx.select({ id: incomeTable.id, sourceId: incomeTable.sourceId }).from(incomeTable).where(eq(incomeTable.userId, s.userId)).all().map((r) => [r.id, r.sourceId]));
      for (const e of costs) {
        const id = (e.incomeId != null ? payoutSource.get(e.incomeId) : null) ?? pick.side();
        tx.update(expenseTable).set({ sourceId: id }).where(eq(expenseTable.id, e.id)).run();
      }
    });
  }

  /**
   * For records that arrive without a source (rows from before sources, older
   * backups, the pre-profiles import): one salaried source per employer, and one
   * freelance "Side income" — reusing what the profile already has, made on first use.
   */
  sourcePicker(s: Session) {
    const existing = this.sourceList(s);
    const key = (v: string) => v.trim().toLowerCase();
    const jobs = new Map(existing.filter((x) => x.type === "salaried").map((x) => [key(x.employer ?? x.name), x.id]));
    let side = existing.find((x) => x.type === "freelance")?.id;
    return {
      salaried: (employer: string, employmentType: EmploymentData["employmentType"]) => {
        let id = jobs.get(key(employer));
        if (id == null) {
          id = this.saveSource(s, { type: "salaried", name: employer, employer, businessName: null, employmentType, notes: null }).id;
          jobs.set(key(employer), id);
        }
        return id;
      },
      side: () => {
        if (side == null) {
          const user = this.db.select().from(users).where(eq(users.id, s.userId)).get();
          side = this.saveSource(s, { type: "freelance", name: "Side income", employer: null, businessName: user?.businessName ?? null, employmentType: null, notes: null }).id;
        }
        return side;
      },
    };
  }

  // ---- reliefs --------------------------------------------------------------

  reliefList(s: Session, taxYear?: number): ReliefDto[] {
    const where = taxYear == null ? eq(reliefTable.userId, s.userId) : and(eq(reliefTable.userId, s.userId), eq(reliefTable.taxYear, taxYear));
    return this.db.select().from(reliefTable).where(where).all()
      .map((r) => ({ id: r.id, taxYear: r.taxYear, expenseId: r.expenseId, ...this.open<ReliefData>(s, "reliefs", r.payload) }))
      .sort((a, b) => a.id - b.id);
  }

  relief(s: Session, id: number): ReliefDto {
    const r = this.reliefList(s).find((x) => x.id === id);
    if (!r) throw new NotFoundException(`Relief ${id} not found`);
    return r;
  }

  saveRelief(s: Session, data: { taxYear: number; expenseId: number | null } & ReliefData, id?: number): ReliefDto {
    if (data.expenseId != null) this.expense(s, data.expenseId);
    const values = { userId: s.userId, taxYear: data.taxYear, expenseId: data.expenseId, payload: this.seal(s, "reliefs", pick(data, ["type", "detail", "amount"])) };
    if (id == null) return this.relief(s, this.db.insert(reliefTable).values(values).returning().get().id);
    this.relief(s, id);
    this.db.update(reliefTable).set(values).where(and(eq(reliefTable.id, id), eq(reliefTable.userId, s.userId))).run();
    return this.relief(s, id);
  }

  deleteRelief(s: Session, id: number) {
    this.relief(s, id);
    this.db.delete(reliefTable).where(and(eq(reliefTable.id, id), eq(reliefTable.userId, s.userId))).run();
  }

  // ---- tax review -----------------------------------------------------------

  taxReviewedAt(s: Session, taxYear: number): string | null {
    return this.db.select().from(taxReviewTable)
      .where(and(eq(taxReviewTable.userId, s.userId), eq(taxReviewTable.taxYear, taxYear))).get()?.reviewedAt ?? null;
  }

  setTaxReviewed(s: Session, taxYear: number, reviewed: boolean) {
    this.db.delete(taxReviewTable).where(and(eq(taxReviewTable.userId, s.userId), eq(taxReviewTable.taxYear, taxYear))).run();
    if (reviewed) this.db.insert(taxReviewTable).values({ userId: s.userId, taxYear, reviewedAt: new Date().toISOString() }).run();
    return { taxYear, reviewedAt: this.taxReviewedAt(s, taxYear) };
  }

  // ---- summary / tax --------------------------------------------------------

  availableYears(s: Session): number[] {
    const years = new Set<number>([new Date().getFullYear()]);
    for (const t of [incomeTable, expenseTable, employmentTable, reliefTable] as const) {
      for (const r of this.db.selectDistinct({ y: t.taxYear }).from(t).where(eq(t.userId, s.userId)).all()) years.add(r.y);
    }
    return [...years].sort((a, b) => b - a);
  }

  computeSummary(s: Session, taxYear: number) {
    const incomes = this.incomeWithCosts(s, taxYear);
    const expenses = this.expenseList(s, taxYear);
    const salary = this.employmentList(s, taxYear);
    const reliefs = this.reliefList(s, taxYear);
    const reviewedAt = this.taxReviewedAt(s, taxYear);

    const freelanceIds = new Set(this.sourceList(s).filter((x) => x.type === "freelance").map((x) => x.id));
    // Salaried sources' expenses are tracked, not deducted, so they're in neither total.
    const linkedExpensesTotal = expenses.filter((e) => e.incomeId !== null).reduce((n, e) => n + e.amount, 0);
    const overheadExpensesTotal = expenses.filter((e) => e.incomeId === null && freelanceIds.has(e.sourceId)).reduce((n, e) => n + e.amount, 0);
    const relief = (t: ReliefType) => reliefs.filter((r) => r.type === t).reduce((n, r) => n + r.amount, 0);
    const sum = (k: "grossPay" | "payeDeducted" | "pension" | "nhf" | "nhis") => salary.reduce((n, e) => n + e[k], 0);

    const tax: TaxResult = computeTax({
      taxYear,
      employmentGross: sum("grossPay"),
      payeAlreadyPaid: sum("payeDeducted"),
      pension: sum("pension") + relief("pension"),
      nhf: sum("nhf") + relief("nhf"),
      nhis: sum("nhis") + relief("nhis"),
      lifeAssurance: relief("life_assurance"),
      sideIncomeGross: incomes.reduce((n, i) => n + i.grossAmount, 0),
      linkedExpenses: linkedExpensesTotal,
      overheadExpenses: overheadExpensesTotal,
      // Only freelance expenses are deductible, each against its own source.
      freelance: this.sourceList(s).filter((x) => x.type === "freelance").map((x) => ({
        gross: incomes.filter((i) => i.sourceId === x.id).reduce((n, i) => n + i.grossAmount, 0),
        deductibleExpenses: expenses.filter((e) => e.sourceId === x.id).reduce((n, e) => n + e.amount, 0),
      })),
      whtAlreadyPaid: incomes.reduce((n, i) => n + i.whtDeducted, 0),
      annualRent: relief("rent"),
      mortgageInterest: relief("mortgage_interest"),
    });
    // The bands file may be unverified, but the profile can confirm it checked them.
    if (!tax.configMissing && !tax.verified && reviewedAt) {
      tax.verified = true;
      tax.lastVerified = reviewedAt.slice(0, 10);
    }

    return { taxYear, incomes, expenses, salary, reliefs, taxReviewedAt: reviewedAt, linkedExpensesTotal, overheadExpensesTotal, sources: this.sourceYear(s, incomes, expenses, salary, tax.taxDue), tax };
  }

  /**
   * Each source's year: its gross, costs and net, what it contributes to
   * income before reliefs, and its proportional share of the one tax figure.
   * Archived sources appear only in years they have records.
   */
  private sourceYear(s: Session, incomes: IncomeDto[], expenses: ExpenseDto[], salary: EmploymentDto[], taxDue: number) {
    const rows = this.sourceList(s).map((src) => {
      const pay = salary.filter((x) => x.sourceId === src.id);
      const payouts = incomes.filter((x) => x.sourceId === src.id);
      const spent = expenses.filter((x) => x.sourceId === src.id);
      const gross = src.type === "salaried" ? pay.reduce((n, x) => n + x.grossPay, 0) : payouts.reduce((n, x) => n + x.grossAmount, 0);
      const costs = spent.reduce((n, x) => n + x.amount, 0);
      const deductibleCosts = src.type === "freelance" ? costs : 0;
      return {
        ...src, gross, costs, deductibleCosts, net: gross - costs,
        contribution: src.type === "salaried" ? gross : Math.max(0, gross - deductibleCosts),
        credits: src.type === "salaried" ? pay.reduce((n, x) => n + x.payeDeducted, 0) : payouts.reduce((n, x) => n + x.whtDeducted, 0),
        records: pay.length + payouts.length + spent.length,
      };
    }).filter((x) => !x.archived || x.records > 0);
    const shares = allocate(taxDue, rows.map((x) => x.contribution));
    const total = rows.reduce((n, x) => n + x.contribution, 0);
    return rows.map((x, i) => ({ ...x, taxShare: shares[i]!, share: total > 0 ? x.contribution / total : 0 }));
  }

  // ---- receipts -------------------------------------------------------------

  private attachmentCounts(s: Session, col: "incomeId" | "expenseId" | "employmentId"): Map<number, number> {
    const counts = new Map<number, number>();
    const rows = this.db.select().from(attachmentTable).where(and(eq(attachmentTable.userId, s.userId), isNotNull(attachmentTable[col]))).all();
    // Count uploads (page 1), not pages, so a 3-page PDF reads as one receipt.
    for (const a of rows) if (a.pageNumber === 1) counts.set(a[col]!, (counts.get(a[col]!) ?? 0) + 1);
    return counts;
  }

  attachmentsOf(s: Session, owner: Owner) {
    const col = "incomeId" in owner ? attachmentTable.incomeId : "expenseId" in owner ? attachmentTable.expenseId : attachmentTable.employmentId;
    const id = Object.values(owner)[0]!;
    return this.db.select().from(attachmentTable).where(and(eq(attachmentTable.userId, s.userId), eq(col, id))).all()
      .sort((a, b) => a.id - b.id)
      .map((a) => this.attachmentDto(s, a));
  }

  attachmentDto(s: Session, a: AttachmentRow) {
    return { id: a.id, filename: a.filename, originalName: this.open<AttachmentData>(s, "attachments", a.payload).originalName, pageNumber: a.pageNumber, sizeBytes: a.sizeBytes };
  }

  attachmentByFilename(s: Session, filename: string): AttachmentRow | undefined {
    return this.db.select().from(attachmentTable).where(and(eq(attachmentTable.userId, s.userId), eq(attachmentTable.filename, filename))).get();
  }

  async readAttachment(s: Session, a: AttachmentRow): Promise<Buffer> {
    return open(s.dek, await fs.readFile(path.join(UPLOAD_DIR, a.filename)), `file:${a.filename}`);
  }

  async deleteAttachment(s: Session, id: number) {
    const a = this.db.select().from(attachmentTable).where(and(eq(attachmentTable.id, id), eq(attachmentTable.userId, s.userId))).get();
    if (!a) throw new NotFoundException(`Attachment ${id} not found`);
    await fs.unlink(path.join(UPLOAD_DIR, a.filename)).catch(() => {});
    this.db.delete(attachmentTable).where(eq(attachmentTable.id, a.id)).run();
  }

  /** Files first: the FK cascade only removes rows, which would orphan files on disk. */
  async purgeAttachmentsOf(s: Session, owner: Owner) {
    for (const a of this.attachmentsOf(s, owner)) await this.deleteAttachment(s, a.id);
  }

  /** Images and PDFs only; PDFs become one image per page. Stored encrypted. */
  async saveAttachments(s: Session, files: Array<{ buffer: Buffer; name: string; mimeType: string }>, target: Owner) {
    for (const file of files) {
      if (file.buffer.byteLength > 10 * 1024 * 1024) throw new Error(`"${file.name}" is over 10 MB.`);
      const isPdf = file.mimeType === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      const isImage = /^image\/(jpeg|png|webp)$/.test(file.mimeType);
      if (!isPdf && !isImage) throw new Error(`"${file.name}" isn’t a JPEG, PNG, WebP or PDF.`);
      const pages = isPdf ? await pdfToImages(file.buffer) : [file.buffer];
      if (pages.length === 0) throw new Error(`Could not read any pages from "${file.name}".`);

      for (let i = 0; i < pages.length; i++) {
        const jpeg = await sharp(pages[i]!)
          .rotate() // honour EXIF orientation — phone photos are sideways otherwise
          .resize(2000, 2000, { fit: "inside", withoutEnlargement: true })
          .jpeg({ quality: 82 })
          .toBuffer();
        await this.storeAttachment(s, jpeg, { originalName: file.name, pageNumber: i + 1, ...target });
      }
    }
  }

  /** Writes one encrypted page and its row. Used by uploads, legacy import and restore. */
  async storeAttachment(
    s: Session,
    jpeg: Buffer,
    meta: { originalName: string; pageNumber: number; incomeId?: number | null; expenseId?: number | null; employmentId?: number | null },
  ) {
    const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}-p${meta.pageNumber}.enc`;
    await fs.writeFile(path.join(UPLOAD_DIR, filename), seal(s.dek, jpeg, `file:${filename}`));
    return this.db.insert(attachmentTable).values({
      userId: s.userId, filename, sizeBytes: jpeg.byteLength, pageNumber: meta.pageNumber,
      incomeId: meta.incomeId ?? null, expenseId: meta.expenseId ?? null, employmentId: meta.employmentId ?? null,
      payload: this.seal<AttachmentData>(s, "attachments", { originalName: meta.originalName }),
    }).returning().get();
  }

  /** Receipt pages grouped by record, for the report's appendix. */
  receiptGroups(s: Session, taxYear: number, sourceIds: number[] | null = null) {
    const keep = (x: { sourceId: number }) => sourceIds == null || sourceIds.includes(x.sourceId);
    const groups: { heading: string; subheading: string; images: ReturnType<RecordsService["attachmentDto"]>[] }[] = [];
    const push = (heading: string, subheading: string, owner: Owner) => {
      const images = this.attachmentsOf(s, owner);
      if (images.length) groups.push({ heading, subheading, images });
    };
    for (const e of this.employmentList(s, taxYear).filter(keep)) push(`Salary — ${e.employer}`, e.periodLabel, { employmentId: e.id });
    for (const i of this.incomeList(s, taxYear).filter(keep)) push(`Income — ${i.client}`, `${i.date}${i.description ? ` · ${i.description}` : ""}`, { incomeId: i.id });
    for (const e of this.expenseList(s, taxYear).filter(keep)) push(`Expense — ${e.description}`, `${e.date}${e.vendor ? ` · ${e.vendor}` : ""}`, { expenseId: e.id });
    return groups;
  }

  // ---- whole-profile operations -------------------------------------------------

  /** Deletes every record and file of the profile; the profile itself stays. */
  async eraseRecords(s: Session) {
    const files = this.db.select({ f: attachmentTable.filename }).from(attachmentTable).where(eq(attachmentTable.userId, s.userId)).all();
    for (const { f } of files) await fs.unlink(path.join(UPLOAD_DIR, f)).catch(() => {});
    this.db.transaction((tx) => {
      tx.delete(attachmentTable).where(eq(attachmentTable.userId, s.userId)).run();
      tx.delete(reliefTable).where(eq(reliefTable.userId, s.userId)).run();
      tx.delete(expenseTable).where(eq(expenseTable.userId, s.userId)).run();
      tx.delete(incomeTable).where(eq(incomeTable.userId, s.userId)).run();
      tx.delete(employmentTable).where(eq(employmentTable.userId, s.userId)).run();
      tx.delete(sourceTable).where(eq(sourceTable.userId, s.userId)).run();
      tx.delete(taxReviewTable).where(eq(taxReviewTable.userId, s.userId)).run();
    });
  }

  storageUsage(s: Session) {
    const att = this.db.select({ n: attachmentTable.sizeBytes }).from(attachmentTable).where(eq(attachmentTable.userId, s.userId)).all();
    const records = this.incomeList(s).length + this.expenseList(s).length + this.employmentList(s).length + this.reliefList(s).length;
    return { bytes: att.reduce((n, a) => n + a.n, 0), files: att.length, records };
  }
}

function pick<T extends object, K extends keyof T>(o: T, keys: K[]): Pick<T, K> {
  const out = {} as Pick<T, K>;
  for (const k of keys) out[k] = o[k];
  return out;
}

function withEmploymentDefaults(d: EmploymentData): EmploymentData {
  return { ...d, employmentType: d.employmentType ?? "full-time" };
}

async function pdfToImages(buffer: Buffer): Promise<Buffer[]> {
  const { pdf } = await import("pdf-to-img");
  const doc = await pdf(buffer, { scale: 2 });
  const out: Buffer[] = [];
  for await (const page of doc) out.push(Buffer.from(page));
  return out;
}

export { DATA_DIR };
