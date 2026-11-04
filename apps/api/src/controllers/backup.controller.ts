import { BadRequestException, Body, Controller, Get, HttpCode, Post, Res, UploadedFiles, UseInterceptors } from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { routes } from "@simple-tax/registry";
import { BackupService } from "../backup.service";
import { ProfilesService } from "../profiles.service";
import { CurrentSession, type Session } from "../sessions";

const backupFile = FilesInterceptor("files", 1, { limits: { fileSize: 500 * 1024 * 1024 } });

function single(files?: Express.Multer.File[]): Buffer {
  const f = files?.[0];
  if (!f) throw new BadRequestException("Choose a backup file.");
  return f.buffer;
}

@Controller()
export class BackupController {
  constructor(
    private readonly backups: BackupService,
    private readonly profiles: ProfilesService,
  ) {}

  /** Download. Opened as a link, so the session id may arrive as ?s=. */
  @Get("backup")
  async download(@CurrentSession() s: Session, @Res() res: Response) {
    const { name, data } = await this.backups.create(s);
    res.setHeader("content-type", "application/octet-stream");
    res.setHeader("content-disposition", `attachment; filename="${name}"`);
    res.setHeader("cache-control", "no-store");
    res.end(data);
  }

  @Post(routes.previewBackup.path)
  @HttpCode(200)
  @UseInterceptors(backupFile)
  preview(@CurrentSession() s: Session, @Body() body: { secret?: string }, @UploadedFiles() files?: Express.Multer.File[]) {
    return this.backups.preview(s, single(files), body.secret || undefined);
  }

  @Post(routes.restoreBackup.path)
  @HttpCode(200)
  @UseInterceptors(backupFile)
  async restore(@CurrentSession() s: Session, @Body() body: { passcode?: string; secret?: string }, @UploadedFiles() files?: Express.Multer.File[]) {
    await this.profiles.verifyPasscode(s, String(body.passcode ?? ""));
    return this.backups.restore(s, single(files), body.secret || undefined);
  }
}
