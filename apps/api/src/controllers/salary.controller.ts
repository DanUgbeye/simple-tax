import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Post, Put, UploadedFiles, UseInterceptors } from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import { eq } from "drizzle-orm";
import { employment as employmentTable } from "@simple-tax/db";
import { toKobo } from "@simple-tax/core";
import { routes, routeFieldSchemas } from "@simple-tax/registry";
import { ZodPipe } from "../zod.pipe";
import { RecordsService, toEmploymentDto } from "../records.service";

type SalaryFields = {
  taxYear: number;
  employer: string;
  periodLabel: string;
  grossPayNaira: number;
  payeDeductedNaira: number;
  pensionNaira: number;
  nhfNaira: number;
  nhisNaira: number;
  notes: string | null;
};

function filesOf(files: Express.Multer.File[] = []) {
  return files.map((f) => ({ buffer: f.buffer, name: f.originalname, mimeType: f.mimetype }));
}

@Controller()
export class SalaryController {
  constructor(private readonly records: RecordsService) {}

  @Get(routes.listSalary.path)
  @HttpCode(200)
  list(@Param(new ZodPipe(routes.listSalary.params)) params: { year: number }) {
    return this.records.employmentForYear(params.year).map(toEmploymentDto);
  }

  @Post(routes.createSalary.path)
  @UseInterceptors(FilesInterceptor("files"))
  async create(
    @Body(new ZodPipe(routeFieldSchemas.createSalary)) body: SalaryFields,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    const row = this.records.db.insert(employmentTable).values({
      taxYear: body.taxYear,
      employer: body.employer,
      periodLabel: body.periodLabel,
      grossPay: toKobo(body.grossPayNaira),
      payeDeducted: toKobo(body.payeDeductedNaira),
      pension: toKobo(body.pensionNaira),
      nhf: toKobo(body.nhfNaira),
      nhis: toKobo(body.nhisNaira),
      notes: body.notes,
    }).returning().get();

    await this.records.saveAttachments(filesOf(files), { employmentId: row.id });
    return toEmploymentDto(row);
  }

  @Put(routes.updateSalary.path)
  @UseInterceptors(FilesInterceptor("files"))
  async update(
    @Param(new ZodPipe(routes.updateSalary.params)) params: { id: number },
    @Body(new ZodPipe(routeFieldSchemas.updateSalary)) body: SalaryFields,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    const row = this.records.db.update(employmentTable).set({
      taxYear: body.taxYear,
      employer: body.employer,
      periodLabel: body.periodLabel,
      grossPay: toKobo(body.grossPayNaira),
      payeDeducted: toKobo(body.payeDeductedNaira),
      pension: toKobo(body.pensionNaira),
      nhf: toKobo(body.nhfNaira),
      nhis: toKobo(body.nhisNaira),
      notes: body.notes,
    }).where(eq(employmentTable.id, params.id)).returning().get();
    if (!row) throw new NotFoundException(`Salary record ${params.id} not found`);

    await this.records.saveAttachments(filesOf(files), { employmentId: row.id });
    return toEmploymentDto(row);
  }

  @Delete(routes.deleteSalary.path)
  async remove(@Param(new ZodPipe(routes.deleteSalary.params)) params: { id: number }) {
    await this.records.purgeAttachmentsOf({ employmentId: params.id });
    this.records.db.delete(employmentTable).where(eq(employmentTable.id, params.id)).run();
    return { ok: true as const };
  }
}
