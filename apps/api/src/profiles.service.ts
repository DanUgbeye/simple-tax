import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException } from "@nestjs/common";
import { users, exports as exportTable, type UserRow } from "@simple-tax/db";
import { eq } from "drizzle-orm";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import {
  PASSCODE_WRAP, RECOVERY_WRAP, RECOVERY_CODE_RE, decryptJson, encryptJson, hashPasscode, newDek, newSalt,
  normaliseRecoveryCode, passcodeMatches, unwrapDek, wrapDek,
} from "./crypto";
import { EXPORT_DIR } from "./config";
import { RecordsService } from "./records.service";
import { SessionStore, type Session } from "./sessions";
import { importLegacyRecords } from "./legacy-import";

export function toProfile(u: UserRow) {
  return { id: u.id, name: u.name, businessName: u.businessName, currency: u.currency, hasHint: Boolean(u.hint) };
}

export function toSessionProfile(u: UserRow) {
  return { ...toProfile(u), autoLockMinutes: u.autoLockMinutes };
}

/**
 * Wrong passcode: tells the lock screen how many tries are left, or how long
 * to wait. 403, not 401 — 401 is reserved for "no unlocked session", which
 * the web treats as "go to the lock screen".
 */
class WrongPasscode extends HttpException {
  constructor(attemptsLeft: number, retryAfterMs: number) {
    super(
      {
        statusCode: HttpStatus.FORBIDDEN,
        message: retryAfterMs > 0 ? "Too many attempts. Try again shortly." : "Incorrect passcode.",
        attemptsLeft,
        retryAfterMs,
      },
      HttpStatus.FORBIDDEN,
    );
  }
}

@Injectable()
export class ProfilesService {
  constructor(
    private readonly records: RecordsService,
    private readonly sessions: SessionStore,
  ) {}

  private get db() {
    return this.records.db;
  }

  list() {
    return this.db.select().from(users).all().sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map(toProfile);
  }

  private user(id: string): UserRow {
    const u = this.db.select().from(users).where(eq(users.id, id)).get();
    if (!u) throw new NotFoundException("Profile not found.");
    return u;
  }

  hint(id: string) {
    return { hint: this.user(id).hint };
  }

  async create(input: { name: string; businessName: string | null; currency: string; passcode: string; hint: string | null; recoveryCode: string }) {
    const recoveryCode = normaliseRecoveryCode(input.recoveryCode);
    if (!RECOVERY_CODE_RE.test(recoveryCode)) throw new BadRequestException("Recovery code is malformed.");
    const isFirst = this.db.select({ id: users.id }).from(users).all().length === 0;

    const dek = newDek();
    const passcodeSalt = newSalt();
    const dekSalt = newSalt();
    const recoverySalt = newSalt();
    const [passcodeHash, dekWrappedByPasscode, dekWrappedByRecovery] = await Promise.all([
      hashPasscode(input.passcode, passcodeSalt),
      wrapDek(dek, input.passcode, dekSalt, PASSCODE_WRAP),
      wrapDek(dek, recoveryCode, recoverySalt, RECOVERY_WRAP),
    ]);
    const id = crypto.randomUUID();
    this.db.insert(users).values({
      id, name: input.name, businessName: input.businessName, currency: input.currency, hint: input.hint,
      passcodeSalt, passcodeHash, dekSalt, dekWrappedByPasscode, recoverySalt, dekWrappedByRecovery,
      recoveryCodeEnc: encryptJson(dek, recoveryCode, `recovery:${id}`),
    }).run();

    const session = this.sessions.open(id, dek);
    // Records from before profiles existed belong to whoever sets up first.
    if (isFirst) await importLegacyRecords(this.records, session);
    this.records.ensureSources(session);
    return { sessionId: session.id, profile: toSessionProfile(this.user(id)) };
  }

  /** Opens a session; rows from before income sources existed get theirs now (needs the key). */
  private unlocked(userId: string, dek: Buffer): string {
    const session = this.sessions.open(userId, dek);
    this.records.ensureSources(session);
    return session.id;
  }

  /** Checks the passcode with the per-profile attempt limit and returns the data key. */
  private async checkPasscode(u: UserRow, passcode: string): Promise<Buffer> {
    const wait = this.sessions.cooldown(u.id);
    if (wait > 0) throw new WrongPasscode(0, wait);
    const ok = await passcodeMatches(passcode, u.passcodeSalt, u.passcodeHash);
    const dek = ok ? await unwrapDek(u.dekWrappedByPasscode, passcode, u.dekSalt, PASSCODE_WRAP) : null;
    if (!dek) {
      const left = this.sessions.fail(u.id);
      throw new WrongPasscode(left, left === 0 ? this.sessions.cooldown(u.id) : 0);
    }
    return dek;
  }

  async unlock(profileId: string, passcode: string) {
    const u = this.user(profileId);
    const dek = await this.checkPasscode(u, passcode);
    return { sessionId: this.unlocked(u.id, dek), profile: toSessionProfile(u) };
  }

  /** Recovery code unwraps the key; the DEK is re-wrapped against the new passcode. */
  async recover(profileId: string, recoveryCodeInput: string, newPasscode: string) {
    const u = this.user(profileId);
    const wait = this.sessions.cooldown(u.id);
    if (wait > 0) throw new WrongPasscode(0, wait);
    const dek = await unwrapDek(u.dekWrappedByRecovery, normaliseRecoveryCode(recoveryCodeInput), u.recoverySalt, RECOVERY_WRAP);
    if (!dek) {
      const left = this.sessions.fail(u.id);
      throw new HttpException(
        { statusCode: 403, message: "That recovery code doesn’t match this profile.", attemptsLeft: left, retryAfterMs: left === 0 ? this.sessions.cooldown(u.id) : 0 },
        403,
      );
    }
    await this.setPasscode(u.id, dek, newPasscode);
    this.sessions.closeAllFor(u.id);
    return { sessionId: this.unlocked(u.id, dek), profile: toSessionProfile(this.user(u.id)) };
  }

  private async setPasscode(userId: string, dek: Buffer, passcode: string) {
    const passcodeSalt = newSalt();
    const dekSalt = newSalt();
    const [passcodeHash, dekWrappedByPasscode] = await Promise.all([hashPasscode(passcode, passcodeSalt), wrapDek(dek, passcode, dekSalt, PASSCODE_WRAP)]);
    this.db.update(users).set({ passcodeSalt, passcodeHash, dekSalt, dekWrappedByPasscode, updatedAt: new Date().toISOString() }).where(eq(users.id, userId)).run();
  }

  /** Confirms the passcode for sensitive actions (restore), with the attempt limit. */
  async verifyPasscode(s: Session, passcode: string) {
    await this.checkPasscode(this.user(s.userId), passcode);
  }

  sessionProfile(s: Session) {
    return toSessionProfile(this.user(s.userId));
  }

  update(s: Session, input: { name?: string; businessName?: string | null; currency?: string; hint?: string | null; autoLockMinutes?: number }) {
    const set: Partial<UserRow> = { updatedAt: new Date().toISOString() };
    if (input.name !== undefined) set.name = input.name;
    if (input.businessName !== undefined) set.businessName = input.businessName || null;
    if (input.currency !== undefined) set.currency = input.currency;
    if (input.hint !== undefined) set.hint = input.hint || null;
    if (input.autoLockMinutes !== undefined) set.autoLockMinutes = input.autoLockMinutes;
    this.db.update(users).set(set).where(eq(users.id, s.userId)).run();
    return this.sessionProfile(s);
  }

  async changePasscode(s: Session, current: string, next: string) {
    await this.checkPasscode(this.user(s.userId), current);
    await this.setPasscode(s.userId, s.dek, next);
    // Other tabs/devices signed in with the old passcode are signed out.
    this.sessions.closeAllFor(s.userId, s.id);
  }

  async revealRecoveryCode(s: Session, passcode: string) {
    const u = this.user(s.userId);
    await this.checkPasscode(u, passcode);
    return { recoveryCode: decryptJson<string>(s.dek, u.recoveryCodeEnc, `recovery:${u.id}`) };
  }

  /** New code; the previous one stops working immediately. */
  async regenerateRecoveryCode(s: Session, passcode: string, generate: () => string) {
    await this.checkPasscode(this.user(s.userId), passcode);
    const recoveryCode = generate();
    const recoverySalt = newSalt();
    const dekWrappedByRecovery = await wrapDek(s.dek, recoveryCode, recoverySalt, RECOVERY_WRAP);
    this.db.update(users).set({
      recoverySalt, dekWrappedByRecovery, recoveryCodeEnc: encryptJson(s.dek, recoveryCode, `recovery:${s.userId}`), updatedAt: new Date().toISOString(),
    }).where(eq(users.id, s.userId)).run();
    return { recoveryCode };
  }

  async resetRecords(s: Session, passcode: string) {
    await this.checkPasscode(this.user(s.userId), passcode);
    await this.records.eraseRecords(s);
    await this.purgeExportFiles(s.userId);
    this.db.delete(exportTable).where(eq(exportTable.userId, s.userId)).run();
  }

  async deleteProfile(s: Session, passcode: string, typedName: string) {
    const u = this.user(s.userId);
    if (typedName.trim() !== u.name) throw new ForbiddenException("Type the profile name exactly to confirm.");
    await this.checkPasscode(u, passcode);
    await this.records.eraseRecords(s);
    await this.purgeExportFiles(u.id);
    this.db.delete(users).where(eq(users.id, u.id)).run(); // cascades exports, reviews
    this.sessions.closeAllFor(u.id);
  }

  private async purgeExportFiles(userId: string) {
    for (const e of this.db.select().from(exportTable).where(eq(exportTable.userId, userId)).all()) {
      if (e.filename) await fs.unlink(path.join(EXPORT_DIR, e.filename)).catch(() => {});
    }
  }
}
