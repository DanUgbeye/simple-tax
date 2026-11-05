import { Injectable, NotFoundException } from "@nestjs/common";
import { exports as exportTable, users, type ExportRow } from "@simple-tax/db";
import { formatMoney } from "@simple-tax/core";
import { and, desc, eq } from "drizzle-orm";
import PDFDocument from "pdfkit";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { EXPORT_DIR } from "./config";
import { open, seal } from "./crypto";
import { RecordsService } from "./records.service";
import type { Session } from "./sessions";

const FONTS = path.resolve(__dirname, "..", "assets", "fonts");
const INK = "#181B1F";
const MUTED = "#606068";
const RULE = "#E4E4E7";
const ACTION = "#2454DB";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const short = (iso: string) => `${iso.slice(8, 10)} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
const RELIEF_LABEL: Record<string, string> = {
  rent: "Rent relief", life_assurance: "Life assurance premium", pension: "Pension contribution",
  nhf: "NHF contribution", nhis: "NHIS contribution", mortgage_interest: "Mortgage interest",
};

export function toExportDto(e: ExportRow) {
  return {
    id: e.id, createdAt: e.createdAt, years: JSON.parse(e.years) as number[], includeReceipts: e.includeReceipts,
    sourceIds: e.sourceIds ? (JSON.parse(e.sourceIds) as number[]) : null,
    status: e.status, sizeBytes: e.sizeBytes, error: e.error,
  };
}

@Injectable()
export class ExportsService {
  constructor(private readonly records: RecordsService) {}

  private get db() {
    return this.records.db;
  }

  list(s: Session) {
    return this.db.select().from(exportTable).where(eq(exportTable.userId, s.userId)).orderBy(desc(exportTable.id)).all().map(toExportDto);
  }

  private row(s: Session, id: number): ExportRow {
    const r = this.db.select().from(exportTable).where(and(eq(exportTable.id, id), eq(exportTable.userId, s.userId))).get();
    if (!r) throw new NotFoundException(`Export ${id} not found`);
    return r;
  }

  /** Records the export as "generating" and builds the PDF in the background. */
  create(s: Session, years: number[], includeReceipts: boolean, sourceIds: number[] | null = null) {
    const sorted = [...new Set(years)].sort((a, b) => a - b);
    const known = new Set(this.records.sourceList(s).map((x) => x.id));
    const picked = sourceIds ? [...new Set(sourceIds)].filter((id) => known.has(id)).sort((a, b) => a - b) : null;
    // Every source picked is the same report as no filter.
    const scope = picked && picked.length > 0 && picked.length < known.size ? JSON.stringify(picked) : null;
    const row = this.db.insert(exportTable).values({
      userId: s.userId, years: JSON.stringify(sorted), includeReceipts, sourceIds: scope, status: "generating", createdAt: new Date().toISOString(),
    }).returning().get();
    void this.generate(s, row.id);
    return toExportDto(row);
  }

  retry(s: Session, id: number) {
    const r = this.row(s, id);
    this.db.update(exportTable).set({ status: "generating", error: null }).where(eq(exportTable.id, r.id)).run();
    void this.generate(s, r.id);
    return toExportDto(this.row(s, id));
  }

  async remove(s: Session, id: number) {
    const r = this.row(s, id);
    if (r.filename) await fs.unlink(path.join(EXPORT_DIR, r.filename)).catch(() => {});
    this.db.delete(exportTable).where(eq(exportTable.id, r.id)).run();
  }

  async file(s: Session, id: number): Promise<{ name: string; data: Buffer }> {
    const r = this.row(s, id);
    if (r.status !== "ready" || !r.filename) throw new NotFoundException("This export isn’t ready.");
    const years = (JSON.parse(r.years) as number[]).join("-");
    return { name: `simpletax-report-${years}.pdf`, data: open(s.dek, await fs.readFile(path.join(EXPORT_DIR, r.filename)), `export:${r.filename}`) };
  }

  /**
   * Runs with a copy of the data key, so locking mid-way still lets the
   * export finish; the key copy is wiped afterwards.
   */
  private async generate(s: Session, id: number) {
    const own: Session = { ...s, dek: Buffer.from(s.dek) };
    try {
      const r = this.row(own, id);
      const pdf = await this.renderPdf(own, JSON.parse(r.years) as number[], r.includeReceipts, r.sourceIds ? (JSON.parse(r.sourceIds) as number[]) : null);
      await fs.mkdir(EXPORT_DIR, { recursive: true });
      if (r.filename) await fs.unlink(path.join(EXPORT_DIR, r.filename)).catch(() => {});
      const filename = `export-${id}-${crypto.randomBytes(6).toString("hex")}.enc`;
      await fs.writeFile(path.join(EXPORT_DIR, filename), seal(own.dek, pdf, `export:${filename}`));
      const stillWanted = this.db.update(exportTable).set({ status: "ready", filename, sizeBytes: pdf.byteLength, error: null }).where(eq(exportTable.id, id)).run().changes > 0;
      // Cancelled (deleted) while it was being built: don't leave the file behind.
      if (!stillWanted) await fs.unlink(path.join(EXPORT_DIR, filename)).catch(() => {});
    } catch (err) {
      this.db.update(exportTable)
        .set({ status: "failed", error: err instanceof Error ? err.message : String(err) })
        .where(eq(exportTable.id, id)).run();
    } finally {
      own.dek.fill(0);
    }
  }

  // ---- PDF (board row 05 "Export report — PDF layout A4") ---------------------------

  /**
   * `sourceIds` limits the report to those sources' records, their net and
   * their allocated share of the tax — which is always computed on all income
   * and stated as such (spec §9).
   */
  async renderPdf(s: Session, years: number[], includeReceipts: boolean, sourceIds: number[] | null = null): Promise<Buffer> {
    const user = this.db.select().from(users).where(eq(users.id, s.userId)).get()!;
    const inScope = (id: number) => sourceIds == null || sourceIds.includes(id);
    const money = (k: number) => formatMoney(k, user.currency);
    const doc = new PDFDocument({ size: "A4", margins: { top: 40, bottom: 56, left: 40, right: 40 }, bufferPages: true, info: { Title: `SimpleTax report ${years.join(", ")}`, Producer: "SimpleTax" } });
    doc.registerFont("body", path.join(FONTS, "NotoSans-Regular.ttf"));
    doc.registerFont("bold", path.join(FONTS, "NotoSans-SemiBold.ttf"));
    doc.registerFont("mono", path.join(FONTS, "NotoSansMono-Medium.ttf"));
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    const done = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));

    const L = doc.page.margins.left;
    const W = doc.page.width - L - doc.page.margins.right;
    const bottom = () => doc.page.height - doc.page.margins.bottom;
    /** Mono caps label; leaves the cursor where it was so callers place rows explicitly. */
    const label = (t: string, x: number, y: number, w?: number, align: "left" | "right" = "left") => {
      const keep = doc.y;
      doc.font("mono").fontSize(7.5).fillColor(MUTED).text(t.toUpperCase(), x, y, { width: w, align, characterSpacing: 0.9, lineBreak: false });
      doc.y = keep;
    };
    const ensure = (h: number) => {
      if (doc.y + h > bottom()) doc.addPage();
    };

    type Col = { label: string; width: number; align?: "left" | "right" };
    const table = (title: string, cols: Col[], rows: string[][], emphasise?: number) => {
      ensure(48);
      label(title, L, doc.y);
      doc.y += 14;
      const head = () => {
        let x = L;
        for (const c of cols) {
          label(c.label, x, doc.y, c.width - 6, c.align);
          x += c.width;
        }
        doc.y += 12;
        doc.moveTo(L, doc.y).lineTo(L + W, doc.y).lineWidth(0.6).strokeColor(RULE).stroke();
        doc.y += 5;
      };
      head();
      if (rows.length === 0) {
        doc.font("body").fontSize(9).fillColor(MUTED).text("Nothing recorded.", L, doc.y);
        doc.y += 6;
      }
      for (const row of rows) {
        doc.font("body").fontSize(9);
        const h = Math.max(...row.map((cell, i) => doc.heightOfString(cell, { width: cols[i]!.width - 6 }))) + 5;
        if (doc.y + h > bottom()) {
          doc.addPage();
          label(`${title} · continued`, L, doc.y);
          doc.y += 14;
          head();
        }
        const y = doc.y;
        let x = L;
        row.forEach((cell, i) => {
          doc.font(i === emphasise ? "bold" : "body").fontSize(9).fillColor(INK).text(cell, x, y, { width: cols[i]!.width - 6, align: cols[i]!.align });
          x += cols[i]!.width;
        });
        doc.y = y + h;
        doc.moveTo(L, doc.y - 2).lineTo(L + W, doc.y - 2).lineWidth(0.4).strokeColor(RULE).stroke();
        doc.y += 3;
      }
      doc.y += 14;
    };
    const cols = (...spec: [string, number, ("left" | "right")?][]) => {
      const fixed = spec.reduce((n, [, w]) => n + w, 0);
      return spec.map(([labelText, w, align], i) => ({ label: labelText, width: i === 1 ? W - fixed + w : w, align }));
    };

    const generated = new Date();
    const stamp = `${generated.toISOString().slice(8, 10)} ${MONTHS[generated.getMonth()]} ${generated.getFullYear()} · ${generated.toTimeString().slice(0, 5)}`;

    years.forEach((year, yi) => {
      if (yi > 0) doc.addPage();
      const full = this.records.computeSummary(s, year);
      const t = full.tax;
      const sources = full.sources.filter((x) => inScope(x.id));
      const sum = {
        ...full,
        incomes: full.incomes.filter((x) => inScope(x.sourceId)),
        expenses: full.expenses.filter((x) => inScope(x.sourceId)),
        salary: full.salary.filter((x) => inScope(x.sourceId)),
      };
      const partial = sourceIds != null;
      const allocated = sources.reduce((n, x) => n + x.taxShare, 0);

      // header
      label(`Tax year records · ${year}`, L, doc.y);
      doc.font("bold").fontSize(15).fillColor(INK).text(`${user.name}${user.businessName ? ` · ${user.businessName}` : ""}`, L, doc.y + 12, { width: W * 0.6 });
      doc.font("body").fontSize(8.5).fillColor(MUTED)
        .text(`Generated ${stamp}`, L + W * 0.55, 40, { width: W * 0.45, align: "right" })
        .text(`Scope: ${partial ? sources.map((x) => x.name).join(", ") || "No sources" : includeReceipts ? "Full report" : "Report without receipts"}`, { width: W * 0.45, align: "right" });
      doc.y = Math.max(doc.y, 82);
      doc.rect(L, doc.y, W, 2).fill(INK);
      doc.y += 14;

      // summary
      const selectedNet = sources.reduce((n, x) => n + x.net, 0);
      const metrics: [string, number, string][] = partial
        ? [
            ["Income · these sources", sources.reduce((n, x) => n + x.gross, 0), INK],
            ["Allocated tax", allocated, INK],
            ["Net after allocated tax", selectedNet - allocated, ACTION],
          ]
        : [
            ["Total income", t.totalIncome, INK],
            ["Estimated tax", t.taxDue, INK],
            ["Net kept", t.totalIncome - t.taxDue, ACTION],
          ];
      const mw = W / 3;
      const my = doc.y;
      metrics.forEach(([name, value, color], i) => {
        const x = L + i * mw + (i ? 14 : 0);
        if (i) doc.moveTo(L + i * mw, my).lineTo(L + i * mw, my + 30).lineWidth(0.6).strokeColor(RULE).stroke();
        label(name, x, my);
        doc.font("bold").fontSize(13).fillColor(t.configMissing && i > 0 ? MUTED : color).text(t.configMissing && i > 0 ? "Unavailable" : money(value), x, my + 11, { width: mw - 16 });
      });
      doc.y = my + 44;
      if (t.configMissing) {
        doc.font("body").fontSize(8.5).fillColor(MUTED).text(`No tax bands are configured for ${year}, so this report lists records only.`, L, doc.y, { width: W });
        doc.y += 10;
      } else if (!t.verified) {
        doc.font("body").fontSize(8.5).fillColor(MUTED).text("Estimate only — tax bands are unverified. Verify against official guidance before filing. Not tax advice.", L, doc.y, { width: W });
        doc.y += 10;
      }
      if (partial && !t.configMissing) {
        doc.font("body").fontSize(8.5).fillColor(MUTED).text(`Allocated share of ${money(t.taxDue)} total estimated tax, computed on all income for ${year}.`, L, doc.y, { width: W });
        doc.y += 10;
      }

      table("Income sources", cols(["Type", 62], ["Source", 0], ["Gross", 84, "right"], ["Costs", 78, "right"], ["Net", 84, "right"], ["Share of tax", 84, "right"]),
        sources.map((x) => [
          x.type === "salaried" ? "Salaried" : "Freelance",
          `${x.name}${x.type === "salaried" && x.costs > 0 ? " · costs not deductible" : ""}`,
          money(x.gross), money(x.costs), money(x.net), t.configMissing ? "—" : money(x.taxShare),
        ]), 4);

      table("Payouts", cols(["Date", 52], ["Client / project", 0], ["Gross", 92, "right"], ["Costs", 86, "right"], ["Net", 92, "right"]),
        sum.incomes.map((i) => [short(i.date), `${i.client}${i.description ? ` · ${i.description}` : ""}`, money(i.grossAmount), money(i.linkedTotal), money(i.net)]), 4);

      const payouts = new Map(this.records.incomeList(s).map((i) => [i.id, i]));
      table("Expenses", cols(["Date", 52], ["Description", 0], ["Linked to", 130], ["Amount", 92, "right"]),
        sum.expenses.map((e) => {
          const p = e.incomeId != null ? payouts.get(e.incomeId) : undefined;
          return [short(e.date), `${e.description}${e.vendor ? ` · ${e.vendor}` : ""}`, p ? `${p.client}${p.taxYear !== e.taxYear ? ` (${p.taxYear})` : ""}` : "Unlinked", money(e.amount)];
        }));

      table("Employment", cols(["Period", 70], ["Employer", 0], ["Gross", 92, "right"], ["PAYE", 86, "right"], ["Net", 92, "right"]),
        sum.salary.map((e) => [e.periodLabel, e.employer, money(e.grossPay), money(e.payeDeducted), money(e.grossPay - e.payeDeducted)]), 4);

      const payslipRows = (["pension", "nhf", "nhis"] as const)
        .map((k) => [k, sum.salary.reduce((n, e) => n + e[k], 0)] as const)
        .filter(([, n]) => n > 0)
        .map(([k, n]) => [RELIEF_LABEL[k]!, "From payslips", money(n)]);
      table("Reliefs", cols(["Type", 150], ["Detail", 0], ["Amount", 100, "right"]),
        [...sum.reliefs.map((r) => [RELIEF_LABEL[r.type] ?? r.type, r.detail || "—", money(r.amount)]), ...payslipRows]);

      // tax snapshot ledger
      if (!t.configMissing) {
        ensure(140);
        label("Tax snapshot", L, doc.y);
        doc.y += 12;
        const ledger: [string, string][] = [
          ["Regime", t.regime],
          ["Taxable income", money(t.taxableIncome)],
          ["Reliefs applied", money(t.totalReliefs)],
          ["Tax due", money(t.taxDue)],
          ["PAYE / WHT withheld", money(t.taxAlreadyPaid)],
          [t.balance >= 0 ? "Tax due after credit" : "Overpaid", money(Math.abs(t.balance))],
        ];
        ledger.forEach(([k, v], i) => {
          doc.moveTo(L, doc.y).lineTo(L + W, doc.y).lineWidth(0.4).strokeColor(RULE).stroke();
          const y = doc.y + 6;
          label(k, L, y + 1);
          doc.font(i === ledger.length - 1 ? "bold" : "body").fontSize(9).fillColor(INK).text(v, L + 150, y, { width: W - 150, align: "right" });
          doc.y = y + 16;
        });
        doc.y += 14;
        if (t.bandCharges.length) {
          table("Bands applied", cols(["Band", 150], ["Rate", 0], ["In band", 110, "right"], ["Tax", 100, "right"]),
            t.bandCharges.map((b) => [b.label, `${(b.rate * 100).toFixed(0)}%`, money(b.amountInBand), money(b.tax)]), 3);
        }
      }
    });

    // receipt appendix
    if (includeReceipts) {
      const groups = years.flatMap((y) => this.records.receiptGroups(s, y, sourceIds).map((g) => ({ ...g, year: y })));
      if (groups.length) {
        doc.addPage();
        label("Receipt appendix", L, doc.y);
        doc.y += 16;
        for (const g of groups) {
          for (const img of g.images) {
            const row = this.records.attachmentByFilename(s, img.filename);
            if (!row) continue;
            const jpeg = await this.records.readAttachment(s, row);
            const maxH = 560;
            ensure(maxH + 40);
            doc.font("bold").fontSize(10).fillColor(INK).text(g.heading, L, doc.y, { width: W });
            doc.font("body").fontSize(8.5).fillColor(MUTED).text(`${g.year} · ${g.subheading} · ${img.originalName}${img.pageNumber > 1 ? ` · page ${img.pageNumber}` : ""}`, { width: W });
            doc.y += 6;
            doc.image(jpeg, L, doc.y, { fit: [W, maxH] });
            doc.y += maxH + 18;
          }
        }
      }
    }

    // footer on every page
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(range.start + i);
      // Writing inside the bottom margin would otherwise start a new page.
      doc.page.margins.bottom = 0;
      const y = doc.page.height - 40;
      doc.moveTo(L, y - 8).lineTo(L + W, y - 8).lineWidth(0.4).strokeColor(RULE).stroke();
      doc.font("body").fontSize(8).fillColor(MUTED).text("Generated locally by SimpleTax · estimates only, not tax advice", L, y, { width: W / 2, lineBreak: false });
      doc.font("mono").fontSize(8).fillColor(MUTED).text(`Page ${i + 1} of ${range.count}`, L + W / 2, y, { width: W / 2, align: "right", lineBreak: false });
    }
    doc.end();
    return done;
  }
}
