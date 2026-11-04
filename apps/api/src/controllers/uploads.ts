import { BadRequestException } from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";

/** Multipart "files" part: up to 10 files of 10 MB each, held in memory. */
export const upload = FilesInterceptor("files", 10, { limits: { fileSize: 10 * 1024 * 1024 } });

export function filesOf(files: Express.Multer.File[] = []) {
  return files.map((f) => ({ buffer: f.buffer, name: f.originalname, mimeType: f.mimetype }));
}

export function validDate(date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) throw new BadRequestException(`Bad date: ${date}`);
  return date;
}
