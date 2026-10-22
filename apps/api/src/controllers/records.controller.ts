import { Controller, Get, HttpCode, NotFoundException, Param } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { income as incomeTable, expenses as expenseTable, employment as employmentTable } from "@simple-tax/db";
import { routes } from "@simple-tax/registry";
import { ZodPipe } from "../zod.pipe";
import { RecordsService, toIncomeDto, toExpenseDto, toEmploymentDto } from "../records.service";

/** Single-record lookups used by the edit pages. */
@Controller()
export class RecordsController {
  constructor(private readonly records: RecordsService) {}

  @Get(routes.getIncome.path)
  @HttpCode(200)
  income(@Param(new ZodPipe(routes.getIncome.params)) params: { id: number }) {
    const row = this.records.db.select().from(incomeTable).where(eq(incomeTable.id, params.id)).get();
    if (!row) throw new NotFoundException(`Income ${params.id} not found`);
    return toIncomeDto(row);
  }

  @Get(routes.getExpense.path)
  @HttpCode(200)
  expense(@Param(new ZodPipe(routes.getExpense.params)) params: { id: number }) {
    const row = this.records.db.select().from(expenseTable).where(eq(expenseTable.id, params.id)).get();
    if (!row) throw new NotFoundException(`Expense ${params.id} not found`);
    return toExpenseDto(row);
  }

  @Get(routes.getSalary.path)
  @HttpCode(200)
  salary(@Param(new ZodPipe(routes.getSalary.params)) params: { id: number }) {
    const row = this.records.db.select().from(employmentTable).where(eq(employmentTable.id, params.id)).get();
    if (!row) throw new NotFoundException(`Salary record ${params.id} not found`);
    return toEmploymentDto(row);
  }
}
