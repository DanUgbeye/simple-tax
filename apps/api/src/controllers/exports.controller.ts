import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Res } from "@nestjs/common";
import type { Response } from "express";
import { routes } from "@simple-tax/registry";
import { ZodPipe } from "../zod.pipe";
import { ExportsService } from "../exports.service";
import { CurrentSession, type Session } from "../sessions";

@Controller()
export class ExportsController {
  constructor(private readonly exportsService: ExportsService) {}

  @Get(routes.listExports.path)
  @HttpCode(200)
  list(@CurrentSession() s: Session) {
    return this.exportsService.list(s);
  }

  @Post(routes.createExport.path)
  create(@CurrentSession() s: Session, @Body(new ZodPipe(routes.createExport.body)) b: { years: number[]; includeReceipts: boolean; sourceIds: number[] | null }) {
    return this.exportsService.create(s, b.years, b.includeReceipts, b.sourceIds);
  }

  @Post(routes.retryExport.path)
  @HttpCode(200)
  retry(@CurrentSession() s: Session, @Param(new ZodPipe(routes.retryExport.params)) p: { id: number }) {
    return this.exportsService.retry(s, p.id);
  }

  @Delete(routes.deleteExport.path)
  async remove(@CurrentSession() s: Session, @Param(new ZodPipe(routes.deleteExport.params)) p: { id: number }) {
    await this.exportsService.remove(s, p.id);
    return { ok: true as const };
  }

  /** The PDF, decrypted. Opened as a link, so the session id may arrive as ?s=. */
  @Get("exports/:id/file")
  async file(@CurrentSession() s: Session, @Param("id", ParseIntPipe) id: number, @Res() res: Response) {
    const { name, data } = await this.exportsService.file(s, id);
    res.setHeader("content-type", "application/pdf");
    res.setHeader("content-disposition", `inline; filename="${name}"`);
    res.setHeader("cache-control", "no-store");
    res.end(data);
  }
}
