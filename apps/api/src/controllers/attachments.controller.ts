import { Controller, Delete, Get, HttpCode, NotFoundException, Param, Query } from "@nestjs/common";
import { eq } from "drizzle-orm";
import path from "node:path";
import fs from "node:fs/promises";
import { attachments as attachmentTable } from "@simple-tax/db";
import { routes } from "@simple-tax/registry";
import type { AttachmentRow } from "@simple-tax/db";
import { ZodPipe } from "../zod.pipe";
import { RecordsService } from "../records.service";
import { UPLOAD_DIR } from "../config";

function toAttachmentDto(a: AttachmentRow) {
  return {
    id: a.id,
    filename: a.filename,
    originalName: a.originalName,
    pageNumber: a.pageNumber,
    sizeBytes: a.sizeBytes,
  };
}

@Controller()
export class AttachmentsController {
  constructor(private readonly records: RecordsService) {}

  @Get(routes.listAttachments.path)
  @HttpCode(200)
  list(
    @Query(new ZodPipe(routes.listAttachments.query))
    query: { incomeId?: number; expenseId?: number; employmentId?: number },
  ) {
    const owner =
      query.incomeId != null ? { incomeId: query.incomeId }
      : query.expenseId != null ? { expenseId: query.expenseId }
      : { employmentId: query.employmentId! };
    return this.records.attachmentsOf(owner).map(toAttachmentDto);
  }

  /** Removes the row AND the file on disk — the FK cascade only covers rows. */
  @Delete(routes.deleteAttachment.path)
  async remove(@Param(new ZodPipe(routes.deleteAttachment.params)) params: { id: number }) {
    const row = this.records.attachmentById(params.id);
    if (!row) throw new NotFoundException(`Attachment ${params.id} not found`);
    await fs.unlink(path.join(UPLOAD_DIR, row.filename)).catch(() => {});
    this.records.db.delete(attachmentTable).where(eq(attachmentTable.id, params.id)).run();
    return { ok: true as const };
  }
}
