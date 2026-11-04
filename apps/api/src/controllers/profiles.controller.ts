import { Body, Controller, Get, HttpCode, Param, Post, Put } from "@nestjs/common";
import { routes } from "@simple-tax/registry";
import { ZodPipe } from "../zod.pipe";
import { ProfilesService } from "../profiles.service";
import { RecordsService } from "../records.service";
import { CurrentSession, Public, SessionStore, type Session } from "../sessions";
import { generateRecoveryCode } from "../crypto";

@Controller()
export class ProfilesController {
  constructor(
    private readonly profiles: ProfilesService,
    private readonly records: RecordsService,
    private readonly sessions: SessionStore,
  ) {}

  // ---- before unlock ----

  @Public()
  @Get(routes.listProfiles.path)
  @HttpCode(200)
  list() {
    return this.profiles.list();
  }

  @Public()
  @Post(routes.createProfile.path)
  create(@Body(new ZodPipe(routes.createProfile.body)) b: { name: string; businessName: string | null; currency: string; passcode: string; hint: string | null; recoveryCode: string }) {
    return this.profiles.create(b);
  }

  @Public()
  @Get(routes.getHint.path)
  @HttpCode(200)
  hint(@Param(new ZodPipe(routes.getHint.params)) p: { id: string }) {
    return this.profiles.hint(p.id);
  }

  @Public()
  @Post(routes.unlock.path)
  @HttpCode(200)
  unlock(@Body(new ZodPipe(routes.unlock.body)) b: { profileId: string; passcode: string }) {
    return this.profiles.unlock(b.profileId, b.passcode);
  }

  @Public()
  @Post(routes.recover.path)
  @HttpCode(200)
  recover(@Body(new ZodPipe(routes.recover.body)) b: { profileId: string; recoveryCode: string; newPasscode: string }) {
    return this.profiles.recover(b.profileId, b.recoveryCode, b.newPasscode);
  }

  // ---- signed in ----

  @Post(routes.lock.path)
  @HttpCode(200)
  lock(@CurrentSession() s: Session) {
    this.sessions.close(s.id);
    return { ok: true as const };
  }

  @Get(routes.getSession.path)
  @HttpCode(200)
  session(@CurrentSession() s: Session) {
    return this.profiles.sessionProfile(s);
  }

  @Put(routes.updateProfile.path)
  update(@CurrentSession() s: Session, @Body(new ZodPipe(routes.updateProfile.body)) b: Parameters<ProfilesService["update"]>[1]) {
    return this.profiles.update(s, b);
  }

  @Post(routes.changePasscode.path)
  @HttpCode(200)
  async changePasscode(@CurrentSession() s: Session, @Body(new ZodPipe(routes.changePasscode.body)) b: { current: string; next: string }) {
    await this.profiles.changePasscode(s, b.current, b.next);
    return { ok: true as const };
  }

  @Post(routes.revealRecoveryCode.path)
  @HttpCode(200)
  reveal(@CurrentSession() s: Session, @Body(new ZodPipe(routes.revealRecoveryCode.body)) b: { passcode: string }) {
    return this.profiles.revealRecoveryCode(s, b.passcode);
  }

  @Post(routes.regenerateRecoveryCode.path)
  @HttpCode(200)
  regenerate(@CurrentSession() s: Session, @Body(new ZodPipe(routes.regenerateRecoveryCode.body)) b: { passcode: string }) {
    return this.profiles.regenerateRecoveryCode(s, b.passcode, generateRecoveryCode);
  }

  @Post(routes.resetRecords.path)
  @HttpCode(200)
  async reset(@CurrentSession() s: Session, @Body(new ZodPipe(routes.resetRecords.body)) b: { passcode: string }) {
    await this.profiles.resetRecords(s, b.passcode);
    return { ok: true as const };
  }

  @Post(routes.deleteProfile.path)
  @HttpCode(200)
  async remove(@CurrentSession() s: Session, @Body(new ZodPipe(routes.deleteProfile.body)) b: { passcode: string; name: string }) {
    await this.profiles.deleteProfile(s, b.passcode, b.name);
    return { ok: true as const };
  }

  @Get(routes.storageUsage.path)
  @HttpCode(200)
  storage(@CurrentSession() s: Session) {
    return this.records.storageUsage(s);
  }
}
