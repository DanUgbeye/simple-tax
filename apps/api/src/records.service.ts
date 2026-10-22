import { Injectable } from "@nestjs/common";
import {
  createDb, type Db,
  income as incomeTable, expenses as expenseTable, employment as employmentTable,
  attachments as attachmentTable, yearSettings as yearSettingsTable,
  type IncomeRow, type ExpenseRow, type EmploymentRow, type AttachmentRow, type YearSettingsRow,
} from "@simple-tax/db";
import { computeTax, type TaxResult } from "@simple-tax/core";
import { eq, desc, sql, inArray, isNotNull } from "drizzle-orm";
import path from "node:path";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import sharp from "sharp";
import { DATA_DIR, UPLOAD_DIR } from "./config";

/**
 * All record access lives in one service — controllers stay thin and the
 * queries mirror the original single-app implementation.
 */
@Injectable()
export class RecordsService {
  readonly db: Db = createDb(DATA_DIR);

  // ---- income ----------------------------------------------------------

  incomeForYear(taxYear: number) {
    return this.db.select().from(incomeTable)
      .where(eq(incomeTable.taxYear, taxYear))
      .orderBy(desc(incomeTable.date)).all();
  }

  /**
   * Deliberately NOT filtered by expense tax year. If you're paid in December
   * and pay your subcontractor in January, the cost still belongs to this job —
   * it's just deducted in the following year.
   */
  incomeWithCosts(taxYear: number) {
    const rows = this.incomeForYear(taxYear);
    const ids = rows.map((r) => r.id);

    const allLinked = ids.length === 0 ? [] :
      this.db.select().from(expenseTable).where(inArray(expenseTable.incomeId, ids)).all();

    const attCounts = this.db.select({
      incomeId: attachmentTable.incomeId,
      n: sql<number>`count(*)`,
    }).from(attachmentTable).groupBy(attachmentTable.incomeId).all();

    return rows.map((r) => {
      const linked = allLinked.filter((e) => e.incomeId === r.id);
      const linkedTotal = linked.reduce((s, e) => s + e.amount, 0);
      return {
        ...toIncomeDto(r),
        linkedExpenses: linked.map(toExpenseDto),
        linkedTotal,
        linkedTotalThisYear: linked.filter((e) => e.taxYear === r.taxYear).reduce((s, e) => s + e.amount, 0),
        crossYearExpenseIds: linked.filter((e) => e.taxYear !== r.taxYear).map((e) => e.id),
        net: r.grossAmount - linkedTotal,
        attachmentCount: attCounts.find((a) => a.incomeId === r.id)?.n ?? 0,
      };
    });
  }

  /** Every income row any expense could link to; links can cross tax years. */
  incomeLookup(): Map<number, IncomeRow> {
    return new Map(this.db.select().from(incomeTable).all().map((r) => [r.id, r]));
  }

  /**
   * Options for the "against which job?" dropdown. Same-year incomes plus the
   * currently-linked one even when it sits in another year — without that the
   * stored link silently reads as "none" and saving destroys it.
   */
  linkOptions(taxYear: number, keepLinkedId?: number): IncomeRow[] {
    const rows = this.db.select().from(incomeTable)
      .where(eq(incomeTable.taxYear, taxYear))
      .orderBy(desc(incomeTable.date)).all();

    if (keepLinkedId != null && !rows.some((r) => r.id === keepLinkedId)) {
      const linked = this.db.select().from(incomeTable)
        .where(eq(incomeTable.id, keepLinkedId)).get();
      if (linked) rows.unshift(linked);
    }
    return rows;
  }

  // ---- expenses ----------------------------------------------------------

  expensesForYear(taxYear: number): ExpenseRow[] {
    return this.db.select().from(expenseTable)
      .where(eq(expenseTable.taxYear, taxYear))
      .orderBy(desc(expenseTable.date)).all();
  }

  crossYearLinks() {
    const linked = this.db.select().from(expenseTable)
      .where(isNotNull(expenseTable.incomeId)).all();
    const incomes = this.incomeLookup();
    return linked.flatMap((e) => {
      const inc = e.incomeId != null ? incomes.get(e.incomeId) : undefined;
      if (!inc || inc.taxYear === e.taxYear) return [];
      return [{ expense: e, income: inc }];
    });
  }

  // ---- salary --------------------------------------------------------------

  employmentForYear(taxYear: number): EmploymentRow[] {
    return this.db.select().from(employmentTable)
      .where(eq(employmentTable.taxYear, taxYear))
      .orderBy(desc(employmentTable.periodLabel)).all();
  }

  // ---- settings ---------------------------------------------------------------

  yearSettings(taxYear: number): YearSettingsRow {
    return this.db.select().from(yearSettingsTable)
      .where(eq(yearSettingsTable.taxYear, taxYear)).get()
      ?? { taxYear, annualRent: 0, lifeAssurance: 0 };
  }

  saveYearSettings(taxYear: number, annualRent: number, lifeAssurance: number) {
    this.db.insert(yearSettingsTable).values({ taxYear, annualRent, lifeAssurance })
      .onConflictDoUpdate({
        target: yearSettingsTable.taxYear,
        set: { annualRent, lifeAssurance },
      }).run();
    return this.yearSettings(taxYear);
  }

  // ---- summary / tax ------------------------------------------------------------

  availableYears(): number[] {
    const years = new Set<number>([new Date().getFullYear()]);
    for (const r of this.db.selectDistinct({ y: incomeTable.taxYear }).from(incomeTable).all()) years.add(r.y);
    for (const r of this.db.selectDistinct({ y: expenseTable.taxYear }).from(expenseTable).all()) years.add(r.y);
    for (const r of this.db.selectDistinct({ y: employmentTable.taxYear }).from(employmentTable).all()) years.add(r.y);
    return [...years].sort((a, b) => b - a);
  }

  computeSummary(taxYear: number) {
    const incomes = this.incomeWithCosts(taxYear);
    const allExpenses = this.expensesForYear(taxYear);
    const salary = this.employmentForYear(taxYear);
    const settings = this.yearSettings(taxYear);

    const linkedExpenses = allExpenses.filter((e) => e.incomeId !== null)
      .reduce((s, e) => s + e.amount, 0);
    const overheadExpenses = allExpenses.filter((e) => e.incomeId === null)
      .reduce((s, e) => s + e.amount, 0);

    const tax: TaxResult = computeTax({
      taxYear,
      employmentGross: salary.reduce((s, e) => s + e.grossPay, 0),
      payeAlreadyPaid: salary.reduce((s, e) => s + e.payeDeducted, 0),
      pension: salary.reduce((s, e) => s + e.pension, 0),
      nhf: salary.reduce((s, e) => s + e.nhf, 0),
      nhis: salary.reduce((s, e) => s + e.nhis, 0),
      lifeAssurance: settings.lifeAssurance,
      sideIncomeGross: incomes.reduce((s, i) => s + i.grossAmount, 0),
      linkedExpenses,
      overheadExpenses,
      whtAlreadyPaid: incomes.reduce((s, i) => s + i.whtDeducted, 0),
      annualRent: settings.annualRent,
    });

    return {
      taxYear,
      incomes,
      expenses: allExpenses.map(toExpenseDto),
      salary: salary.map(toEmploymentDto),
      settings: toSettingsDto(settings),
      linkedExpensesTotal: linkedExpenses,
      overheadExpensesTotal: overheadExpenses,
      tax,
    };
  }

  // ---- receipts -------------------------------------------------------------------

  receiptGroupsForYear(taxYear: number) {
    const all = this.db.select().from(attachmentTable).all();
    const groups: {
      heading: string;
      subheading: string;
      images: { id: number; filename: string; originalName: string; pageNumber: number }[];
    }[] = [];

    const push = (heading: string, subheading: string, imgs: AttachmentRow[]) => {
      if (imgs.length === 0) return;
      groups.push({
        heading,
        subheading,
        images: imgs
          .sort((a, b) => a.pageNumber - b.pageNumber)
          .map((a) => ({ id: a.id, filename: a.filename, originalName: a.originalName, pageNumber: a.pageNumber })),
      });
    };

    for (const s of this.employmentForYear(taxYear)) {
      push(`Salary — ${s.employer}`, s.periodLabel, all.filter((a) => a.employmentId === s.id));
    }
    for (const i of this.incomeForYear(taxYear)) {
      push(`Income — ${i.client}`, `${i.date}${i.description ? ` · ${i.description}` : ""}`, all.filter((a) => a.incomeId === i.id));
    }
    for (const e of this.expensesForYear(taxYear)) {
      push(`Expense — ${e.vendor}`, `${e.date} · ${e.category}`, all.filter((a) => a.expenseId === e.id));
    }

    return groups;
  }

  attachmentsOf(owner: { incomeId?: number } | { expenseId?: number } | { employmentId?: number }): AttachmentRow[] {
    const col =
      "incomeId" in owner ? attachmentTable.incomeId
      : "expenseId" in owner ? attachmentTable.expenseId
      : attachmentTable.employmentId;
    const id = Object.values(owner)[0]!;
    return this.db.select().from(attachmentTable).where(eq(col, id))
      .orderBy(attachmentTable.pageNumber).all();
  }

  attachmentById(id: number): AttachmentRow | undefined {
    return this.db.select().from(attachmentTable).where(eq(attachmentTable.id, id)).get();
  }

  /**
   * The attachment ROWS cascade away via the foreign key, but the JPEGs on
   * disk would be orphaned — so files go first while we can still find them.
   */
  async purgeAttachmentsOf(owner: { incomeId?: number } | { expenseId?: number } | { employmentId?: number }) {
    for (const a of this.attachmentsOf(owner)) {
      await fs.unlink(path.join(UPLOAD_DIR, a.filename)).catch(() => {});
      this.db.delete(attachmentTable).where(eq(attachmentTable.id, a.id)).run();
    }
  }

  /**
   * Everything lands on disk as a JPEG, whatever came in. A PDF becomes one
   * image per page, so the PDF export stays a pure layout problem.
   */
  async saveAttachments(
    files: Array<{ buffer: Buffer; name: string; mimeType: string }>,
    target: { incomeId?: number } | { expenseId?: number } | { employmentId?: number },
  ) {
    const saved: AttachmentRow[] = [];
    for (const file of files) {
      if (file.buffer.byteLength > 25 * 1024 * 1024) {
        throw new Error(`"${file.name}" exceeds the 25MB limit.`);
      }
      const isPdf = file.mimeType === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      const pages = isPdf ? await pdfToImages(file.buffer) : [file.buffer];
      if (pages.length === 0) throw new Error(`Could not read any pages from "${file.name}".`);

      for (let i = 0; i < pages.length; i++) {
        const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}-p${i + 1}.jpg`;
        const out = await sharp(pages[i]!)
          .rotate() // honour EXIF orientation — phone photos are sideways otherwise
          .resize(2000, 2000, { fit: "inside", withoutEnlargement: true })
          .jpeg({ quality: 82 })
          .toBuffer();
        await fs.writeFile(path.join(UPLOAD_DIR, filename), out);

        saved.push(this.db.insert(attachmentTable).values({
          filename,
          originalName: file.name,
          mimeType: "image/jpeg",
          sizeBytes: out.byteLength,
          pageNumber: i + 1,
          incomeId: "incomeId" in target ? (target.incomeId ?? null) : null,
          expenseId: "expenseId" in target ? (target.expenseId ?? null) : null,
          employmentId: "employmentId" in target ? (target.employmentId ?? null) : null,
        }).returning().get());
      }
    }
    return saved;
  }
}

async function pdfToImages(buffer: Buffer): Promise<Buffer[]> {
  const { pdf } = await import("pdf-to-img");
  const doc = await pdf(buffer, { scale: 2 });
  const out: Buffer[] = [];
  for await (const page of doc) out.push(Buffer.from(page));
  return out;
}

// ---- row -> DTO mappers (rows carry createdAt etc. that never cross the wire)

export function toIncomeDto(r: IncomeRow) {
  return {
    id: r.id, date: r.date, taxYear: r.taxYear, client: r.client,
    description: r.description, grossAmount: r.grossAmount, whtDeducted: r.whtDeducted,
  };
}

export function toExpenseDto(r: ExpenseRow) {
  return {
    id: r.id, date: r.date, taxYear: r.taxYear, vendor: r.vendor,
    description: r.description, amount: r.amount, category: r.category, incomeId: r.incomeId,
  };
}

export function toEmploymentDto(r: EmploymentRow) {
  return {
    id: r.id, taxYear: r.taxYear, employer: r.employer, periodLabel: r.periodLabel,
    grossPay: r.grossPay, payeDeducted: r.payeDeducted,
    pension: r.pension, nhf: r.nhf, nhis: r.nhis, notes: r.notes,
  };
}

export function toSettingsDto(r: YearSettingsRow) {
  return { taxYear: r.taxYear, annualRent: r.annualRent, lifeAssurance: r.lifeAssurance };
}
