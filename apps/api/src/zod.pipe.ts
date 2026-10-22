import { BadRequestException, Injectable, PipeTransform } from "@nestjs/common";
import { ZodError, type ZodType } from "zod";

/** Validates and parses an incoming value against a registry schema. */
@Injectable()
export class ZodPipe implements PipeTransform {
  constructor(private readonly schema: ZodType) {}

  transform(value: unknown) {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new BadRequestException(formatZodError(result.error));
    }
    return result.data;
  }
}

export function formatZodError(error: ZodError): string {
  return error.issues
    .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
    .join("; ");
}
