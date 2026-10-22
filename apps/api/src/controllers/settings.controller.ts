import { Body, Controller, Get, HttpCode, Param, Put } from "@nestjs/common";
import { yearSettings as yearSettingsTable } from "@simple-tax/db";
import { toKobo } from "@simple-tax/core";
import { routes } from "@simple-tax/registry";
import { ZodPipe } from "../zod.pipe";
import { RecordsService, toSettingsDto } from "../records.service";

@Controller()
export class SettingsController {
  constructor(private readonly records: RecordsService) {}

  @Get(routes.getSettings.path)
  @HttpCode(200)
  get(@Param(new ZodPipe(routes.getSettings.params)) params: { year: number }) {
    return toSettingsDto(this.records.yearSettings(params.year));
  }

  @Put(routes.saveSettings.path)
  save(
    @Param(new ZodPipe(routes.saveSettings.params)) params: { year: number },
    @Body(new ZodPipe(routes.saveSettings.body)) body: { annualRentNaira: number; lifeAssuranceNaira: number },
  ) {
    const row = this.records.db.insert(yearSettingsTable).values({
      taxYear: params.year,
      annualRent: toKobo(body.annualRentNaira),
      lifeAssurance: toKobo(body.lifeAssuranceNaira),
    }).onConflictDoUpdate({
      target: yearSettingsTable.taxYear,
      set: { annualRent: toKobo(body.annualRentNaira), lifeAssurance: toKobo(body.lifeAssuranceNaira) },
    }).returning().get();
    return toSettingsDto(row);
  }
}
