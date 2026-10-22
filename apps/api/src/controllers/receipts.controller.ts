import { Controller, Get, HttpCode, NotFoundException, Param, Res } from "@nestjs/common";
import type { Response } from "express";
import path from "node:path";
import fs from "node:fs";
import { routes } from "@simple-tax/registry";
import { ZodPipe } from "../zod.pipe";
import { RecordsService } from "../records.service";
import { UPLOAD_DIR } from "../config";

@Controller()
export class ReceiptsController {
  constructor(private readonly records: RecordsService) {}

  @Get(routes.listReceiptGroups.path)
  @HttpCode(200)
  groups(@Param(new ZodPipe(routes.listReceiptGroups.params)) params: { year: number }) {
    return this.records.receiptGroupsForYear(params.year);
  }

  /** Serves a receipt image from the uploads dir. Filenames are server-generated. */
  @Get("files/:filename")
  file(@Param("filename") filename: string, @Res() res: Response) {
    // Reject anything that isn't exactly what saveAttachment generates.
    if (!/^[\w]+-[\w]+-p\d+\.jpg$/.test(filename)) throw new NotFoundException();
    const full = path.join(UPLOAD_DIR, filename);
    if (!full.startsWith(UPLOAD_DIR) || !fs.existsSync(full)) throw new NotFoundException();

    res.setHeader("content-type", "image/jpeg");
    res.setHeader("cache-control", "public, max-age=31536000, immutable");
    fs.createReadStream(full).pipe(res);
  }
}
