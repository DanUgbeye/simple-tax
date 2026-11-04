import { Controller, Delete, Get, HttpCode, NotFoundException, Param, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { routes } from "@simple-tax/registry";
import { ZodPipe } from "../zod.pipe";
import { RecordsService } from "../records.service";
import { CurrentSession, type Session } from "../sessions";

@Controller()
export class AttachmentsController {
  constructor(private readonly records: RecordsService) {}

  @Get(routes.listAttachments.path)
  @HttpCode(200)
  list(@CurrentSession() s: Session, @Query(new ZodPipe(routes.listAttachments.query)) q: { incomeId?: number; expenseId?: number; employmentId?: number }) {
    const owner = q.incomeId != null ? { incomeId: q.incomeId } : q.expenseId != null ? { expenseId: q.expenseId } : { employmentId: q.employmentId! };
    return this.records.attachmentsOf(s, owner);
  }

  @Delete(routes.deleteAttachment.path)
  async remove(@CurrentSession() s: Session, @Param(new ZodPipe(routes.deleteAttachment.params)) p: { id: number }) {
    await this.records.deleteAttachment(s, p.id);
    return { ok: true as const };
  }

  @Get(routes.listReceiptGroups.path)
  @HttpCode(200)
  groups(@CurrentSession() s: Session, @Param(new ZodPipe(routes.listReceiptGroups.params)) p: { year: number }) {
    return this.records.receiptGroups(s, p.year);
  }

  /**
   * A receipt page, decrypted for the signed-in profile. <img> can't send
   * headers, so the session id comes as ?s=; responses are never cached.
   */
  @Get("files/:filename")
  async file(@CurrentSession() s: Session, @Param("filename") filename: string, @Res() res: Response) {
    if (!/^[\w]+-[\w]+-p\d+\.enc$/.test(filename)) throw new NotFoundException();
    const row = this.records.attachmentByFilename(s, filename);
    if (!row) throw new NotFoundException();
    const jpeg = await this.records.readAttachment(s, row);
    res.setHeader("content-type", "image/jpeg");
    res.setHeader("cache-control", "no-store");
    res.end(jpeg);
  }
}
