import { Controller, Get, HttpCode, Param, Query } from "@nestjs/common";
import { routes } from "@simple-tax/registry";
import { ZodPipe } from "../zod.pipe";
import { RecordsService } from "../records.service";
import { CurrentSession, type Session } from "../sessions";

const option = (r: { id: number; date: string; client: string; grossAmount: number; taxYear: number; sourceId: number }) => ({
  id: r.id, date: r.date, client: r.client, grossAmount: r.grossAmount, taxYear: r.taxYear, sourceId: r.sourceId,
});

@Controller()
export class YearsController {
  constructor(private readonly records: RecordsService) {}

  @Get(routes.listYears.path)
  @HttpCode(200)
  list(@CurrentSession() s: Session) {
    return { years: this.records.availableYears(s) };
  }

  /** Every payout across all years, for resolving cross-year links. */
  @Get(routes.allIncomes.path)
  @HttpCode(200)
  allIncomes(@CurrentSession() s: Session) {
    return this.records.incomeList(s).map(option);
  }

  @Get(routes.listLinkOptions.path)
  @HttpCode(200)
  linkOptions(
    @CurrentSession() s: Session,
    @Param(new ZodPipe(routes.listLinkOptions.params)) p: { year: number },
    @Query(new ZodPipe(routes.listLinkOptions.query)) q: { keepLinkedId?: number },
  ) {
    const all = this.records.incomeList(s);
    return all.filter((r) => r.taxYear === p.year || r.id === q.keepLinkedId).map(option);
  }
}
