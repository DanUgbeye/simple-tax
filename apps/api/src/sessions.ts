import { createParamDecorator, Injectable, SetMetadata, UnauthorizedException, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import crypto from "node:crypto";

/**
 * Unlocked sessions live in server memory only (doc §3 · Sessions): the data
 * key never touches disk unwrapped, and restarting the API locks everyone.
 * The web keeps the session id in memory too, so a relaunch is always locked.
 */
export type Session = { id: string; userId: string; dek: Buffer; lastSeen: number };

/** Safety net if a tab is left open; the web's auto-lock is usually sooner. */
const IDLE_LIMIT_MS = 12 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const COOLDOWN_MS = 30_000;

@Injectable()
export class SessionStore {
  private readonly sessions = new Map<string, Session>();
  private readonly attempts = new Map<string, { fails: number; lockedUntil: number }>();

  open(userId: string, dek: Buffer): Session {
    const s: Session = { id: crypto.randomBytes(32).toString("base64url"), userId, dek, lastSeen: Date.now() };
    this.sessions.set(s.id, s);
    this.attempts.delete(userId);
    return s;
  }

  get(id: string | undefined): Session | null {
    if (!id) return null;
    const s = this.sessions.get(id);
    if (!s) return null;
    if (Date.now() - s.lastSeen > IDLE_LIMIT_MS) {
      this.close(id);
      return null;
    }
    s.lastSeen = Date.now();
    return s;
  }

  close(id: string) {
    const s = this.sessions.get(id);
    if (s) s.dek.fill(0);
    this.sessions.delete(id);
  }

  /** Ends every session for a profile (passcode change, delete). */
  closeAllFor(userId: string, except?: string) {
    for (const [id, s] of this.sessions) if (s.userId === userId && id !== except) this.close(id);
  }

  // ---- brute-force limit: 5 wrong passcodes → 30s cooldown, per profile ----

  /** Milliseconds left in the cooldown, or 0. */
  cooldown(userId: string): number {
    const a = this.attempts.get(userId);
    return a ? Math.max(0, a.lockedUntil - Date.now()) : 0;
  }

  /** Records a failure; returns attempts left (0 means the cooldown started). */
  fail(userId: string): number {
    const a = this.attempts.get(userId) ?? { fails: 0, lockedUntil: 0 };
    a.fails += 1;
    if (a.fails >= MAX_ATTEMPTS) {
      a.fails = 0;
      a.lockedUntil = Date.now() + COOLDOWN_MS;
      this.attempts.set(userId, a);
      return 0;
    }
    this.attempts.set(userId, a);
    return MAX_ATTEMPTS - a.fails;
  }
}

export const PUBLIC = "simple-tax:public";
/** Marks a route as reachable without an unlocked session. */
export const Public = () => SetMetadata(PUBLIC, true);

type Req = { headers: Record<string, string | string[] | undefined>; query: Record<string, unknown>; session?: Session };

function sessionIdOf(req: Req): string | undefined {
  const h = req.headers["x-session-id"];
  if (typeof h === "string" && h) return h;
  // <img>/<a> requests for receipts and exports can't set headers.
  const q = req.query?.s;
  return typeof q === "string" && q ? q : undefined;
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly store: SessionStore,
  ) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Req>();
    const session = this.store.get(sessionIdOf(req));
    if (session) req.session = session;
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, [ctx.getHandler(), ctx.getClass()])) return true;
    if (!session) throw new UnauthorizedException("Locked. Unlock your profile to continue.");
    return true;
  }
}

/** The unlocked session for this request (guarded routes only). */
export const CurrentSession = createParamDecorator((_: unknown, ctx: ExecutionContext): Session => {
  const s = ctx.switchToHttp().getRequest<Req>().session;
  if (!s) throw new UnauthorizedException("Locked. Unlock your profile to continue.");
  return s;
});
