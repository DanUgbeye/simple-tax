import { Controller, Get, HttpCode, Param } from "@nestjs/common";
import { routes } from "@simple-tax/registry";
import { ZodPipe } from "../zod.pipe";
import { RecordsService } from "../records.service";

@Controller()
export class SummaryController {
  constructor(private readonly records: RecordsService) {}

  @Get(routes.getSummary.path)
  @HttpCode(200)
  summary(@Param(new ZodPipe(routes.getSummary.params)) params: { year: number }) {
    return this.records.computeSummary(params.year);
  }
}
