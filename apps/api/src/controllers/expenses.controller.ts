import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UploadedFiles, UseInterceptors } from "@nestjs/common";
import { toKobo } from "@simple-tax/core";
import { routes, routeFieldSchemas } from "@simple-tax/registry";
import { ZodPipe } from "../zod.pipe";
import { RecordsService } from "../records.service";
import { CurrentSession, type Session } from "../sessions";
import { filesOf, upload, validDate } from "./uploads";
import { attach } from "./income.controller";

type ExpenseFields = { sourceId: number; date: string; description: string; vendor: string | null; amountNaira: number; category: string; incomeId: number | null };

const data = (b: ExpenseFields) => ({
  sourceId: b.sourceId, date: validDate(b.date), description: b.description, vendor: b.vendor, amount: toKobo(b.amountNaira), category: b.category, incomeId: b.incomeId,
});

@Controller()
export class ExpensesController {
  constructor(private readonly records: RecordsService) {}

  @Get(routes.listExpenses.path)
  @HttpCode(200)
  list(@CurrentSession() s: Session, @Param(new ZodPipe(routes.listExpenses.params)) p: { year: number }) {
    return this.records.expenseList(s, p.year);
  }

  @Get(routes.getExpense.path)
  @HttpCode(200)
  get(@CurrentSession() s: Session, @Param(new ZodPipe(routes.getExpense.params)) p: { id: number }) {
    return this.records.expense(s, p.id);
  }

  @Post(routes.createExpense.path)
  @UseInterceptors(upload)
  async create(@CurrentSession() s: Session, @Body(new ZodPipe(routeFieldSchemas.createExpense)) b: ExpenseFields, @UploadedFiles() files?: Express.Multer.File[]) {
    const row = this.records.saveExpense(s, data(b));
    await attach(() => this.records.saveAttachments(s, filesOf(files), { expenseId: row.id }));
    return row;
  }

  @Put(routes.updateExpense.path)
  @UseInterceptors(upload)
  async update(
    @CurrentSession() s: Session,
    @Param(new ZodPipe(routes.updateExpense.params)) p: { id: number },
    @Body(new ZodPipe(routeFieldSchemas.updateExpense)) b: ExpenseFields,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    const row = this.records.saveExpense(s, data(b), p.id);
    await attach(() => this.records.saveAttachments(s, filesOf(files), { expenseId: row.id }));
    return row;
  }

  @Delete(routes.deleteExpense.path)
  async remove(@CurrentSession() s: Session, @Param(new ZodPipe(routes.deleteExpense.params)) p: { id: number }) {
    await this.records.deleteExpense(s, p.id);
    return { ok: true as const };
  }
}
