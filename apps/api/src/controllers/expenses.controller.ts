import { BadRequestException, Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Post, Put, UploadedFiles, UseInterceptors } from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import { eq } from "drizzle-orm";
import { expenses as expenseTable } from "@simple-tax/db";
import { toKobo } from "@simple-tax/core";
import { routes, routeFieldSchemas } from "@simple-tax/registry";
import { ZodPipe } from "../zod.pipe";
import { RecordsService, toExpenseDto } from "../records.service";

type ExpenseFields = {
  date: string;
  vendor: string;
  description: string | null;
  amountNaira: number;
  category: string;
  incomeId: number | null;
};

function filesOf(files: Express.Multer.File[] = []) {
  return files.map((f) => ({ buffer: f.buffer, name: f.originalname, mimeType: f.mimetype }));
}

@Controller()
export class ExpensesController {
  constructor(private readonly records: RecordsService) {}

  @Get(routes.listExpenses.path)
  @HttpCode(200)
  list(@Param(new ZodPipe(routes.listExpenses.params)) params: { year: number }) {
    return this.records.expensesForYear(params.year).map(toExpenseDto);
  }

  @Post(routes.createExpense.path)
  @UseInterceptors(FilesInterceptor("files"))
  async create(
    @Body(new ZodPipe(routeFieldSchemas.createExpense)) body: ExpenseFields,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    if (!body.date || Number.isNaN(Date.parse(body.date))) throw new BadRequestException(`Bad date: ${body.date}`);
    const row = this.records.db.insert(expenseTable).values({
      date: body.date,
      taxYear: Number(body.date.slice(0, 4)),
      vendor: body.vendor,
      description: body.description,
      amount: toKobo(body.amountNaira),
      category: body.category,
      incomeId: body.incomeId,
    }).returning().get();

    await this.records.saveAttachments(filesOf(files), { expenseId: row.id });
    return toExpenseDto(row);
  }

  @Put(routes.updateExpense.path)
  @UseInterceptors(FilesInterceptor("files"))
  async update(
    @Param(new ZodPipe(routes.updateExpense.params)) params: { id: number },
    @Body(new ZodPipe(routeFieldSchemas.updateExpense)) body: ExpenseFields,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    if (!body.date || Number.isNaN(Date.parse(body.date))) throw new BadRequestException(`Bad date: ${body.date}`);
    const row = this.records.db.update(expenseTable).set({
      date: body.date,
      taxYear: Number(body.date.slice(0, 4)),
      vendor: body.vendor,
      description: body.description,
      amount: toKobo(body.amountNaira),
      category: body.category,
      incomeId: body.incomeId,
    }).where(eq(expenseTable.id, params.id)).returning().get();
    if (!row) throw new NotFoundException(`Expense ${params.id} not found`);

    await this.records.saveAttachments(filesOf(files), { expenseId: row.id });
    return toExpenseDto(row);
  }

  @Delete(routes.deleteExpense.path)
  async remove(@Param(new ZodPipe(routes.deleteExpense.params)) params: { id: number }) {
    await this.records.purgeAttachmentsOf({ expenseId: params.id });
    this.records.db.delete(expenseTable).where(eq(expenseTable.id, params.id)).run();
    return { ok: true as const };
  }
}
