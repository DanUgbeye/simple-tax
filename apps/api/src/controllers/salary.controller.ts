import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UploadedFiles, UseInterceptors } from "@nestjs/common";
import { toKobo } from "@simple-tax/core";
import { routes, routeFieldSchemas } from "@simple-tax/registry";
import { ZodPipe } from "../zod.pipe";
import { RecordsService, type EmploymentData } from "../records.service";
import { CurrentSession, type Session } from "../sessions";
import { filesOf, upload } from "./uploads";
import { attach } from "./income.controller";

type SalaryFields = {
  taxYear: number; employer: string; periodLabel: string; employmentType: EmploymentData["employmentType"];
  grossPayNaira: number; payeDeductedNaira: number; pensionNaira: number; nhfNaira: number; nhisNaira: number; notes: string | null;
};

const data = (b: SalaryFields) => ({
  taxYear: b.taxYear, employer: b.employer, periodLabel: b.periodLabel, employmentType: b.employmentType,
  grossPay: toKobo(b.grossPayNaira), payeDeducted: toKobo(b.payeDeductedNaira), pension: toKobo(b.pensionNaira),
  nhf: toKobo(b.nhfNaira), nhis: toKobo(b.nhisNaira), notes: b.notes,
});

@Controller()
export class SalaryController {
  constructor(private readonly records: RecordsService) {}

  @Get(routes.listSalary.path)
  @HttpCode(200)
  list(@CurrentSession() s: Session, @Param(new ZodPipe(routes.listSalary.params)) p: { year: number }) {
    return this.records.employmentList(s, p.year);
  }

  @Get(routes.getSalary.path)
  @HttpCode(200)
  get(@CurrentSession() s: Session, @Param(new ZodPipe(routes.getSalary.params)) p: { id: number }) {
    return this.records.employment(s, p.id);
  }

  @Post(routes.createSalary.path)
  @UseInterceptors(upload)
  async create(@CurrentSession() s: Session, @Body(new ZodPipe(routeFieldSchemas.createSalary)) b: SalaryFields, @UploadedFiles() files?: Express.Multer.File[]) {
    const row = this.records.saveEmployment(s, data(b));
    await attach(() => this.records.saveAttachments(s, filesOf(files), { employmentId: row.id }));
    return row;
  }

  @Put(routes.updateSalary.path)
  @UseInterceptors(upload)
  async update(
    @CurrentSession() s: Session,
    @Param(new ZodPipe(routes.updateSalary.params)) p: { id: number },
    @Body(new ZodPipe(routeFieldSchemas.updateSalary)) b: SalaryFields,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    const row = this.records.saveEmployment(s, data(b), p.id);
    await attach(() => this.records.saveAttachments(s, filesOf(files), { employmentId: row.id }));
    return row;
  }

  @Delete(routes.deleteSalary.path)
  async remove(@CurrentSession() s: Session, @Param(new ZodPipe(routes.deleteSalary.params)) p: { id: number }) {
    await this.records.deleteEmployment(s, p.id);
    return { ok: true as const };
  }
}
