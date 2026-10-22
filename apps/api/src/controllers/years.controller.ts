import { Controller, Get, HttpCode, Param, Query } from "@nestjs/common";
import { routes } from "@simple-tax/registry";
import { ZodPipe } from "../zod.pipe";
import { RecordsService } from "../records.service";

@Controller()
export class YearsController {
  constructor(private readonly records: RecordsService) {}

  @Get(routes.listYears.path)
  @HttpCode(200)
  list() {
    return { years: this.records.availableYears() };
  }

  /** Every income row across all years, for resolving cross-year links. */
  @Get(routes.allIncomes.path)
  @HttpCode(200)
  allIncomes() {
    return [...this.records.incomeLookup().values()].map((r) => ({
      id: r.id, date: r.date, client: r.client, grossAmount: r.grossAmount, taxYear: r.taxYear,
    }));
  }

  /** Options for the "against which job?" dropdown. */
  @Get(routes.listLinkOptions.path)
  @HttpCode(200)
  linkOptions(
    @Param(new ZodPipe(routes.listLinkOptions.params)) params: { year: number },
    @Query(new ZodPipe(routes.listLinkOptions.query)) query: { keepLinkedId?: number },
  ) {
    return this.records.linkOptions(params.year, query.keepLinkedId).map((r) => ({
      id: r.id, date: r.date, client: r.client, grossAmount: r.grossAmount, taxYear: r.taxYear,
    }));
  }
}
