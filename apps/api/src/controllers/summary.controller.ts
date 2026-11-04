import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from "@nestjs/common";
import { toKobo, type ReliefType } from "@simple-tax/core";
import { routes } from "@simple-tax/registry";
import { ZodPipe } from "../zod.pipe";
import { RecordsService } from "../records.service";
import { CurrentSession, type Session } from "../sessions";

type ReliefBody = { taxYear: number; type: ReliefType; detail: string; amountNaira: number; expenseId: number | null };
const relief = (b: ReliefBody) => ({ taxYear: b.taxYear, type: b.type, detail: b.detail, amount: toKobo(b.amountNaira), expenseId: b.expenseId });

/** Year summary, reliefs and the tax-band review. */
@Controller()
export class SummaryController {
  constructor(private readonly records: RecordsService) {}

  @Get(routes.getSummary.path)
  @HttpCode(200)
  summary(@CurrentSession() s: Session, @Param(new ZodPipe(routes.getSummary.params)) p: { year: number }) {
    return this.records.computeSummary(s, p.year);
  }

  @Put(routes.saveTaxReview.path)
  review(@CurrentSession() s: Session, @Param(new ZodPipe(routes.saveTaxReview.params)) p: { year: number }, @Body(new ZodPipe(routes.saveTaxReview.body)) b: { reviewed: boolean }) {
    return this.records.setTaxReviewed(s, p.year, b.reviewed);
  }

  @Get(routes.listReliefs.path)
  @HttpCode(200)
  reliefs(@CurrentSession() s: Session, @Param(new ZodPipe(routes.listReliefs.params)) p: { year: number }) {
    return this.records.reliefList(s, p.year);
  }

  @Post(routes.createRelief.path)
  createRelief(@CurrentSession() s: Session, @Body(new ZodPipe(routes.createRelief.body)) b: ReliefBody) {
    return this.records.saveRelief(s, relief(b));
  }

  @Put(routes.updateRelief.path)
  updateRelief(@CurrentSession() s: Session, @Param(new ZodPipe(routes.updateRelief.params)) p: { id: number }, @Body(new ZodPipe(routes.updateRelief.body)) b: ReliefBody) {
    return this.records.saveRelief(s, relief(b), p.id);
  }

  @Delete(routes.deleteRelief.path)
  deleteRelief(@CurrentSession() s: Session, @Param(new ZodPipe(routes.deleteRelief.params)) p: { id: number }) {
    this.records.deleteRelief(s, p.id);
    return { ok: true as const };
  }
}
