import crypto from "node:crypto";
import { promisify } from "node:util";

/**
 * Profile crypto (docs/flows-and-ui.md §3).
 *
 *  - DEK: random 256-bit data key per profile. Encrypts record payloads and
 *    receipt files with AES-256-GCM.
 *  - The DEK is stored twice, wrapped by keys derived from the passcode and
 *    from the recovery code (PBKDF2-SHA256, separate salts).
 *  - The passcode is also checked against its own PBKDF2 hash (separate salt
 *    and context string), compared in constant time.
 *
 * Losing both the passcode and the recovery code makes a profile's data
 * unrecoverable — by design.
 */

const pbkdf2 = promisify(crypto.pbkdf2);

/** 600k per OWASP guidance. Tests may lower it with PBKDF2_ITERATIONS. */
export const ITERATIONS = Number(process.env.PBKDF2_ITERATIONS) || 600_000;
const IV_BYTES = 12;
const TAG_BYTES = 16;

export const randomBytes = (n: number) => crypto.randomBytes(n);
export const newDek = () => crypto.randomBytes(32);
export const newSalt = () => crypto.randomBytes(16);

/** Key-encryption key from a secret. `context` keeps hash and wrap keys distinct. */
export function deriveKey(secret: string, salt: Buffer, context: string): Promise<Buffer> {
  return pbkdf2(`${context}:${secret}`, salt, ITERATIONS, 32, "sha256");
}

export async function hashPasscode(passcode: string, salt: Buffer): Promise<Buffer> {
  return deriveKey(passcode, salt, "simple-tax/passcode-check");
}

export async function passcodeMatches(passcode: string, salt: Buffer, expected: Buffer): Promise<boolean> {
  const actual = await hashPasscode(passcode, salt);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

/** iv | tag | ciphertext */
export function seal(key: Buffer, plain: Buffer, aad?: string): Buffer {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  if (aad) cipher.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ct]);
}

/** Throws if the key is wrong or the data was tampered with. */
export function open(key: Buffer, sealed: Buffer, aad?: string): Buffer {
  const iv = sealed.subarray(0, IV_BYTES);
  const tag = sealed.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
  const ct = sealed.subarray(IV_BYTES + TAG_BYTES);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  if (aad) decipher.setAAD(Buffer.from(aad));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]);
}

export async function wrapDek(dek: Buffer, secret: string, salt: Buffer, context: string): Promise<Buffer> {
  return seal(await deriveKey(secret, salt, context), dek, "dek");
}

/** Returns null when the secret is wrong. */
export async function unwrapDek(wrapped: Buffer, secret: string, salt: Buffer, context: string): Promise<Buffer | null> {
  try {
    return open(await deriveKey(secret, salt, context), wrapped, "dek");
  } catch {
    return null;
  }
}

export const PASSCODE_WRAP = "simple-tax/dek-by-passcode";
export const RECOVERY_WRAP = "simple-tax/dek-by-recovery";

/** Record payloads: JSON → base64 sealed text, bound to the table name. */
export function encryptJson(dek: Buffer, value: unknown, table: string): string {
  return seal(dek, Buffer.from(JSON.stringify(value)), table).toString("base64");
}

export function decryptJson<T>(dek: Buffer, payload: string, table: string): T {
  return JSON.parse(open(dek, Buffer.from(payload, "base64"), table).toString("utf8")) as T;
}

// ---- recovery codes ---------------------------------------------------------

const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // no 0/O/1/I/L
export const RECOVERY_CODE_RE = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{5}(-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{5}){4}$/;

export function generateRecoveryCode(): string {
  const chars: string[] = [];
  while (chars.length < 25) {
    // rejection sampling keeps the distribution uniform
    const b = crypto.randomBytes(1)[0]!;
    if (b < 248) chars.push(CODE_ALPHABET[b % CODE_ALPHABET.length]!);
  }
  return [0, 5, 10, 15, 20].map((i) => chars.slice(i, i + 5).join("")).join("-");
}

/** Accepts lowercase, spaces or missing dashes. */
export function normaliseRecoveryCode(input: string): string {
  const raw = input.toUpperCase().replace(/[^0-9A-Z]/g, "");
  return raw.length === 25 ? [0, 5, 10, 15, 20].map((i) => raw.slice(i, i + 5)).join("-") : input.trim().toUpperCase();
}
