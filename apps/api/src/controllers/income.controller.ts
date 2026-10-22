import { BadRequestException, Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Post, Put, UploadedFiles, UseInterceptors } from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import { eq } from "drizzle-orm";
import { income as incomeTable } from "@simple-tax/db";
import { toKobo } from "@simple-tax/core";
import { routes, routeFieldSchemas } from "@simple-tax/registry";
import { ZodPipe } from "../zod.pipe";
import { RecordsService, toIncomeDto } from "../records.service";

type IncomeFields = {
  date: string;
  client: string;
  description: string | null;
  grossAmountNaira: number;
  whtDeductedNaira: number;
};

function filesOf(files: Express.Multer.File[] = []) {
  return files.map((f) => ({ buffer: f.buffer, name: f.originalname, mimeType: f.mimetype }));
}

/**
 * Each handler validates its inputs against the matching registry schema, so
 * the wire format here and the client's expectations can't drift.
 */
@Controller()
export class IncomeController {
  constructor(private readonly records: RecordsService) {}

  @Get(routes.listIncome.path)
  @HttpCode(200)
  list(@Param(new ZodPipe(routes.listIncome.params)) params: { year: number }) {
    return this.records.incomeWithCosts(params.year);
  }

  @Post(routes.createIncome.path)
  @UseInterceptors(FilesInterceptor("files"))
  async create(
    @Body(new ZodPipe(routeFieldSchemas.createIncome)) body: IncomeFields,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    if (!body.date || Number.isNaN(Date.parse(body.date))) throw new BadRequestException(`Bad date: ${body.date}`);
    const taxYear = Number(body.date.slice(0, 4));
    const row = this.records.db.insert(incomeTable).values({
      date: body.date,
      taxYear,
      client: body.client,
      description: body.description,
      grossAmount: toKobo(body.grossAmountNaira),
      whtDeducted: toKobo(body.whtDeductedNaira),
    }).returning().get();

    await this.records.saveAttachments(filesOf(files), { incomeId: row.id });
    return toIncomeDto(row);
  }

  @Put(routes.updateIncome.path)
  @UseInterceptors(FilesInterceptor("files"))
  async update(
    @Param(new ZodPipe(routes.updateIncome.params)) params: { id: number },
    @Body(new ZodPipe(routeFieldSchemas.updateIncome)) body: IncomeFields,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    if (!body.date || Number.isNaN(Date.parse(body.date))) throw new BadRequestException(`Bad date: ${body.date}`);
    const taxYear = Number(body.date.slice(0, 4));
    const row = this.records.db.update(incomeTable).set({
      date: body.date,
      taxYear,
      client: body.client,
      description: body.description,
      grossAmount: toKobo(body.grossAmountNaira),
      whtDeducted: toKobo(body.whtDeductedNaira),
    }).where(eq(incomeTable.id, params.id)).returning().get();
    if (!row) throw new NotFoundException(`Income ${params.id} not found`);

    await this.records.saveAttachments(filesOf(files), { incomeId: row.id });
    return toIncomeDto(row);
  }

  @Delete(routes.deleteIncome.path)
  async remove(@Param(new ZodPipe(routes.deleteIncome.params)) params: { id: number }) {
    await this.records.purgeAttachmentsOf({ incomeId: params.id });
    this.records.db.delete(incomeTable).where(eq(incomeTable.id, params.id)).run();
    return { ok: true as const };
  }
}
