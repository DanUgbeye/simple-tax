import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UploadedFiles, UseInterceptors } from "@nestjs/common";
import { toKobo } from "@simple-tax/core";
import { routes, routeFieldSchemas } from "@simple-tax/registry";
import { ZodPipe } from "../zod.pipe";
import { RecordsService } from "../records.service";
import { CurrentSession, type Session } from "../sessions";
import { filesOf, upload, validDate } from "./uploads";

type IncomeFields = { sourceId: number; date: string; client: string; description: string | null; grossAmountNaira: number; whtDeductedNaira: number };

const data = (b: IncomeFields) => ({
  sourceId: b.sourceId, date: validDate(b.date), client: b.client, description: b.description, grossAmount: toKobo(b.grossAmountNaira), whtDeducted: toKobo(b.whtDeductedNaira),
});

@Controller()
export class IncomeController {
  constructor(private readonly records: RecordsService) {}

  @Get(routes.listIncome.path)
  @HttpCode(200)
  list(@CurrentSession() s: Session, @Param(new ZodPipe(routes.listIncome.params)) p: { year: number }) {
    return this.records.incomeWithCosts(s, p.year);
  }

  @Get(routes.getIncome.path)
  @HttpCode(200)
  get(@CurrentSession() s: Session, @Param(new ZodPipe(routes.getIncome.params)) p: { id: number }) {
    return this.records.income(s, p.id);
  }

  @Post(routes.createIncome.path)
  @UseInterceptors(upload)
  async create(@CurrentSession() s: Session, @Body(new ZodPipe(routeFieldSchemas.createIncome)) b: IncomeFields, @UploadedFiles() files?: Express.Multer.File[]) {
    const row = this.records.saveIncome(s, data(b));
    await attach(() => this.records.saveAttachments(s, filesOf(files), { incomeId: row.id }));
    return row;
  }

  @Put(routes.updateIncome.path)
  @UseInterceptors(upload)
  async update(
    @CurrentSession() s: Session,
    @Param(new ZodPipe(routes.updateIncome.params)) p: { id: number },
    @Body(new ZodPipe(routeFieldSchemas.updateIncome)) b: IncomeFields,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    const row = this.records.saveIncome(s, data(b), p.id);
    await attach(() => this.records.saveAttachments(s, filesOf(files), { incomeId: row.id }));
    return row;
  }

  @Delete(routes.deleteIncome.path)
  async remove(@CurrentSession() s: Session, @Param(new ZodPipe(routes.deleteIncome.params)) p: { id: number }) {
    await this.records.deleteIncome(s, p.id);
    return { ok: true as const };
  }
}

/** Upload problems (wrong type, unreadable PDF) are the user's to fix: 400, not 500. */
export async function attach(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (err) {
    throw new BadRequestException(err instanceof Error ? err.message : String(err));
  }
}
