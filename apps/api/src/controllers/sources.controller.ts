import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from "@nestjs/common";
import type { SourceType } from "@simple-tax/core";
import { routes } from "@simple-tax/registry";
import { ZodPipe } from "../zod.pipe";
import { RecordsService, type SourceData } from "../records.service";
import { CurrentSession, type Session } from "../sessions";

@Controller()
export class SourcesController {
  constructor(private readonly records: RecordsService) {}

  @Get(routes.listSources.path)
  @HttpCode(200)
  list(@CurrentSession() s: Session) {
    return this.records.sourceList(s);
  }

  @Post(routes.createSource.path)
  create(@CurrentSession() s: Session, @Body(new ZodPipe(routes.createSource.body)) b: { type: SourceType } & SourceData) {
    return this.records.saveSource(s, b);
  }

  @Put(routes.updateSource.path)
  update(
    @CurrentSession() s: Session,
    @Param(new ZodPipe(routes.updateSource.params)) p: { id: number },
    @Body(new ZodPipe(routes.updateSource.body)) b: SourceData & { archived?: boolean },
  ) {
    return this.records.saveSource(s, b, p.id);
  }

  @Delete(routes.deleteSource.path)
  remove(@CurrentSession() s: Session, @Param(new ZodPipe(routes.deleteSource.params)) p: { id: number }) {
    this.records.deleteSource(s, p.id);
    return { ok: true as const };
  }
}
