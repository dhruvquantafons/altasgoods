import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { and, eq, ne, sql } from "drizzle-orm";
import type { Redis } from "ioredis";
import { devToolsEnabled, env } from "../../config/env.js";
import type { Db, Tx } from "../../db/client.js";
import { users } from "../../db/schema.js";
import { ApiError, conflict, forbidden, notFound, RateLimitError } from "../../common/errors.js";
import { RateLimitService, waitMessage, type Limit } from "../../common/rate-limit.service.js";
import type { Clock } from "../../common/infra.module.js";
import { CLOCK, DB, EMAIL_PROVIDER, REDIS } from "../../common/tokens.js";
import type { EmailProvider } from "./email.provider.js";
import { emailChangedEmail, emailVerificationEmail, passwordChangedEmail, passwordResetEmail } from "./emails.js";
import { clientKey } from "./client-ip.js";
import { AccountDeletionService } from "./account-deletion.service.js";
import { InvitesService } from "./invites.service.js";
import { decoyHash, hashPassword, verifyPassword } from "./password.js";
import { TokensService, type Grants } from "./tokens.service.js";

const CODE_TTL_SECONDS = 10 * 60;
const CODE_MAX_ATTEMPTS = 5;
const CODE_REQUESTS_PER_WINDOW = 5;
const WINDOW_SECONDS = 15 * 60;
const HOUR_SECONDS = 3600;
const RESEND_AFTER_SECONDS = 30;
const PASSWORD_CHANGE_FAILURES_PER_WINDOW = 10;

/**
 * Returns a pending code (KEYS[1]) as it was, and adds one to its tries unless
 * all of them (ARGV[1]) are used. One step, so many guesses sent together still
 * get that many tries in total, not that many each.
 */
const TAKE_CODE_TRY = `
local raw = redis.call("GET", KEYS[1])
if not raw then return false end
local pending = cjson.decode(raw)
if pending.attempts < tonumber(ARGV[1]) then
  pending.attempts = pending.attempts + 1
  redis.call("SET", KEYS[1], cjson.encode(pending), "KEEPTTL")
end
return raw`;

/**
 * Wrong passwords are counted three ways. An attempt is counted before its
 * password is checked, and given back when the password was right:
 * - per email and client address (10 per 15 minutes): the lock a guesser hits,
 *   which leaves the owner, signing in from anywhere else, alone;
 * - per client address across emails (30 per 15 minutes): one address trying
 *   many accounts;
 * - per email from every address (100 per hour): a safety valve against a guess
 *   spread over many addresses. It is far above what an owner mistyping ever
 *   reaches, so casual abuse cannot lock them out, yet it keeps a distributed
 *   attack on one account to a crawl.
 * Unknown emails count the same as real ones, so the answers never reveal
 * which emails have accounts. A correct password clears only its own email and
 * address pair.
 */
const loginLimits = (email: string, ip: string): [Limit, Limit, Limit] => [
  { key: `login:fail:${email}:${ip}`, max: 10, window: WINDOW_SECONDS },
  { key: `login:fail-ip:${ip}`, max: 30, window: WINDOW_SECONDS },
  { key: `login:fail:${email}`, max: 100, window: HOUR_SECONDS },
];
const SIGNUPS_PER_HOUR_PER_IP = 10;
const CODE_REQUESTS_PER_HOUR_PER_IP = 20;

const hashCode = (challengeId: string, code: string) => createHash("sha256").update(`${challengeId}:${code}:${env().JWT_SECRET}`).digest("hex");
const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
const normalizeEmail = (email: string) => email.trim().toLowerCase();
const sameEmail = (email: string) => sql`lower(${users.email}) = ${normalizeEmail(email)}`;

const maskEmail = (email: string) => email.replace(/^(.)(.*)(@.*)$/, (_, a: string, mid: string, d: string) => `${a}${"*".repeat(Math.min(mid.length, 6))}${d}`);

const isUniqueViolation = (e: unknown) => (e as { code?: string; cause?: { code?: string } }).code === "23505" || (e as { cause?: { code?: string } }).cause?.code === "23505";

type Meta = { userAgent?: string; ip?: string };

@Injectable()
export class AuthService {
  private readonly logger = new Logger("Auth");

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(EMAIL_PROVIDER) private readonly email: EmailProvider,
    @Inject(TokensService) private readonly tokens: TokensService,
    @Inject(InvitesService) private readonly invites: InvitesService,
    @Inject(AccountDeletionService) private readonly deletion: AccountDeletionService,
    @Inject(RateLimitService) private readonly rateLimits: RateLimitService,
  ) {}

  /** Counts a request against a window (15 minutes unless given) and refuses once it is over the limit. */
  private limit(key: string, max: number, message: string, code = "RATE_LIMITED", window = WINDOW_SECONDS) {
    return this.rateLimits.limit(key, max, message, code, window);
  }

  /**
   * Counts a sign in attempt before the password is looked at, or refuses it
   * while any of its counts is used up. Attempts sent all at once are counted
   * one by one, so they cannot slip past together.
   */
  private async reserveLogin(limits: Limit[]) {
    const wait = await this.rateLimits.reserve(limits);
    if (wait) throw new RateLimitError("LOGIN_RATE_LIMITED", `Too many attempts. Please wait ${waitMessage(wait)}, or reset your password.`, wait);
  }

  /** Reads a pending emailed code and uses up one of its tries, in one step. Null when there is none. */
  private async takeCodeTry<T extends { hash: string; attempts: number }>(key: string) {
    const raw = (await this.redis.eval(TAKE_CODE_TRY, 1, key, CODE_MAX_ATTEMPTS)) as string | null;
    return raw ? (JSON.parse(raw) as T) : null;
  }

  private async session(userId: string, meta: Meta, isNewUser: boolean) {
    const pair = await this.tokens.issue(userId, await this.grants(userId), meta);
    return { ...pair, user: await this.me(userId), isNewUser };
  }

  /** Creates a shopper account. Staff accounts are made with the admin:create script. */
  async signup(input: { name: string; email: string; password: string }, meta: Meta) {
    await this.limit(`signup:ip:${clientKey(meta.ip)}`, SIGNUPS_PER_HOUR_PER_IP, "Too many accounts made from this network. Please try again later.", "SIGNUP_RATE_LIMITED", HOUR_SECONDS);
    const email = normalizeEmail(input.email);
    const taken = () => conflict("EMAIL_TAKEN", "An account with this email already exists. Sign in, or reset your password.");
    const [existing] = await this.db.select({ id: users.id }).from(users).where(sameEmail(email));
    if (existing) throw taken();
    const passwordHash = await hashPassword(input.password);
    const [user] = await this.db
      .insert(users)
      .values({ email, name: input.name, passwordHash })
      .returning({ id: users.id })
      .catch((e: unknown) => {
        throw isUniqueViolation(e) ? taken() : e;
      });
    return this.session(user!.id, meta, true);
  }

  async login(input: { email: string; password: string }, meta: Meta) {
    const email = normalizeEmail(input.email);
    const limits = loginLimits(email, clientKey(meta.ip));
    await this.reserveLogin(limits);
    const [user] = await this.db.select().from(users).where(sameEmail(email));
    // an unknown email costs a full hash too, so timing does not reveal which emails have accounts
    const ok = await verifyPassword(input.password, user?.passwordHash ?? (await decoyHash()));
    // a deleted account answers like a wrong password, so nothing says an account once existed
    if (!user || user.status === "DELETED" || !user.passwordHash || !ok) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "That email and password do not match. Try again, or reset your password.");
    }
    const [pair, address, everywhere] = limits;
    await this.rateLimits.release(address.key, everywhere.key);
    if (user.status === "BLOCKED") throw new ApiError(403, "ACCOUNT_BLOCKED", "This account is blocked. Contact AltasGoods support.");
    // only this email and address: a lock another address earned stays
    await this.rateLimits.clear(pair.key);
    return this.session(user.id, meta, false);
  }

  /**
   * Emails a code to reset the password. Answers the same whether or not the
   * email has an account, so the form cannot be used to find out who shops here.
   */
  async requestPasswordReset(rawEmail: string, meta: Meta) {
    const email = normalizeEmail(rawEmail);
    await this.limit(`pwreset:req-ip:${clientKey(meta.ip)}`, CODE_REQUESTS_PER_HOUR_PER_IP, "Too many codes requested from this network. Please try again later.", "OTP_RATE_LIMITED", HOUR_SECONDS);
    await this.limit(`pwreset:req:${email}`, CODE_REQUESTS_PER_WINDOW, "Too many codes requested. Please try again in 15 minutes.", "OTP_RATE_LIMITED");
    const response = {
      email: maskEmail(email),
      expiresAt: new Date(this.clock.now().getTime() + CODE_TTL_SECONDS * 1000).toISOString(),
      resendAfterSeconds: RESEND_AFTER_SECONDS,
    };
    const [user] = await this.db.select({ id: users.id, status: users.status }).from(users).where(sameEmail(email));
    if (!user || user.status !== "ACTIVE") return response;

    const code = newCode();
    await this.redis.set(`pwreset:${user.id}`, JSON.stringify({ hash: hashCode(`reset:${user.id}`, code), attempts: 0 }), "EX", CODE_TTL_SECONDS);
    await this.email.send(passwordResetEmail(email, code, CODE_TTL_SECONDS / 60));
    return { ...response, ...(devToolsEnabled() ? { devCode: code } : {}) };
  }

  /** Checks the emailed code, sets the new password, signs out every other device and signs this one in. */
  async resetPassword(input: { email: string; code: string; password: string }, meta: Meta) {
    const expired = () => new ApiError(400, "OTP_EXPIRED", "This code has expired. Request a new one.");
    const [user] = await this.db.select({ id: users.id, email: users.email, status: users.status }).from(users).where(sameEmail(input.email));
    if (!user || user.status === "DELETED") throw expired();
    const key = `pwreset:${user.id}`;
    const pending = await this.takeCodeTry(key);
    if (!pending) throw expired();
    if (pending.attempts >= CODE_MAX_ATTEMPTS) throw new ApiError(429, "OTP_LOCKED", "Too many wrong attempts. Request a new code.");
    const expected = Buffer.from(pending.hash, "hex");
    const given = Buffer.from(hashCode(`reset:${user.id}`, input.code), "hex");
    if (!timingSafeEqual(expected, given)) {
      const left = CODE_MAX_ATTEMPTS - pending.attempts - 1;
      throw new ApiError(400, "OTP_INCORRECT", left > 0 ? `That code is not right. ${left} attempts left.` : "Too many wrong attempts. Request a new code.");
    }
    if (user.status === "BLOCKED") throw new ApiError(403, "ACCOUNT_BLOCKED", "This account is blocked. Contact AltasGoods support.");
    // lift the sign in lock on this address, and the per email valve
    const [here, , everywhere] = loginLimits(normalizeEmail(user.email), clientKey(meta.ip));
    // of two requests with the same right code, only the one that removes it goes on
    if (!(await this.redis.del(key))) throw expired();
    await this.rateLimits.clear(here.key, everywhere.key);
    // the code proves the address is theirs
    await this.db
      .update(users)
      .set({ passwordHash: await hashPassword(input.password), emailVerifiedAt: this.clock.now(), mustChangePassword: false })
      .where(eq(users.id, user.id));
    await this.tokens.revokeAll(user.id);
    await this.email.send(passwordChangedEmail(user.email)).catch((e: Error) => this.logger.warn(`Password changed notice not sent: ${e.message}`));
    return this.session(user.id, meta, false);
  }

  async refresh(refreshToken: string, meta: { userAgent?: string; ip?: string }) {
    const { userId: _userId, ...pair } = await this.tokens.rotate(refreshToken, (id, db) => this.grants(id, db), meta);
    return pair;
  }

  logout(refreshToken: string) {
    return this.tokens.revoke(refreshToken);
  }

  /**
   * Staff roles and the "password change required" flag, as carried in the
   * access token. A blocked account gets no new token, so a refresh fails.
   */
  async grants(userId: string, db: Tx = this.db): Promise<Grants> {
    const [user] = await db.select({ staff: users.staffRoles, status: users.status, pwc: users.mustChangePassword }).from(users).where(eq(users.id, userId));
    if (!user || user.status !== "ACTIVE") throw new ApiError(401, "REFRESH_INVALID", "Please sign in again.");
    return { staff: user.staff, pwc: user.pwc };
  }

  /**
   * Accepts a staff invite: sets the chosen password and signs in. The link
   * came to their inbox, so it also confirms the email address.
   */
  async acceptInvite(input: { token: string; password: string }, meta: Meta) {
    const invalid = () => new ApiError(400, "INVITE_INVALID", "This invite link has expired or was already used. Ask a Super Admin to send a new one.");
    const userId = await this.invites.consume(input.token);
    if (!userId) throw invalid();
    const [user] = await this.db.select({ id: users.id, email: users.email, status: users.status, staff: users.staffRoles }).from(users).where(eq(users.id, userId));
    // removed or disabled since the invite went out
    if (!user || user.status !== "ACTIVE" || !user.staff.length) throw invalid();
    await this.db
      .update(users)
      .set({ passwordHash: await hashPassword(input.password), mustChangePassword: false, emailVerifiedAt: this.clock.now() })
      .where(eq(users.id, user.id));
    // any session from before (a shopper made staff, say) ends with the new password
    await this.tokens.revokeAll(user.id);
    const [here, , everywhere] = loginLimits(normalizeEmail(user.email), clientKey(meta.ip));
    await this.rateLimits.clear(here.key, everywhere.key);
    return this.session(user.id, meta, false);
  }

  async me(userId: string) {
    const [user] = await this.db.select().from(users).where(eq(users.id, userId));
    if (!user) throw notFound("User");
    if (user.status === "DELETED") throw new ApiError(401, "UNAUTHENTICATED", "Please sign in to continue.");
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      emailVerified: !!user.emailVerifiedAt,
      staffRoles: user.staffRoles,
      mustChangePassword: user.mustChangePassword,
      createdAt: user.createdAt.toISOString(),
    };
  }

  /** Changes the password with the current one, and signs out every other device. */
  async changePassword(userId: string, sessionId: string, input: { currentPassword: string; newPassword: string }) {
    const [user] = await this.db.select({ email: users.email, passwordHash: users.passwordHash }).from(users).where(eq(users.id, userId));
    if (!user) throw notFound("User");
    if (!(await this.passwordMatches(userId, user.passwordHash, input.currentPassword))) {
      throw new ApiError(400, "PASSWORD_INCORRECT", "Your current password is not right. If you have forgotten it, sign out and use Forgot password.");
    }
    // a password of their own replaces a temporary one
    await this.db.update(users).set({ passwordHash: await hashPassword(input.newPassword), mustChangePassword: false }).where(eq(users.id, userId));
    await this.tokens.revokeOthers(userId, sessionId);
    await this.email.send(passwordChangedEmail(user.email)).catch((e: Error) => this.logger.warn(`Password changed notice not sent: ${e.message}`));
  }

  /**
   * Checks a signed-in user's password. Wrong guesses are counted per account
   * (shared by password change, email change and account deletion), so a stolen session
   * cannot guess quickly; at the limit the check is refused outright.
   */
  private async passwordMatches(userId: string, hash: string | null, password: string) {
    const failures = `pwchange:fail:${userId}`;
    const wait = await this.rateLimits.reserve([{ key: failures, max: PASSWORD_CHANGE_FAILURES_PER_WINDOW, window: WINDOW_SECONDS }]);
    if (wait) throw new RateLimitError("LOGIN_RATE_LIMITED", `Too many attempts. Please wait ${waitMessage(wait)}, or reset your password.`, wait);
    if (hash && (await verifyPassword(password, hash))) {
      await this.rateLimits.release(failures);
      return true;
    }
    return false;
  }

  /**
   * Deletes (anonymises) a shopper's own account. It takes the password
   * again, so a borrowed session cannot do it. Staff accounts are removed by
   * a Super Admin in Staff, never from here.
   */
  async deleteAccount(userId: string, password: string) {
    const [user] = await this.db.select({ passwordHash: users.passwordHash, staff: users.staffRoles }).from(users).where(eq(users.id, userId));
    if (!user) throw notFound("User");
    if (user.staff.length) throw conflict("STAFF_ACCOUNT", "Ask a Super Admin to remove your staff access first.");
    if (!(await this.passwordMatches(userId, user.passwordHash, password))) throw forbidden("That password is not right.", "PASSWORD_INCORRECT");
    await this.deletion.delete(userId);
  }

  signOutOthers(userId: string, sessionId: string) {
    return this.tokens.revokeOthers(userId, sessionId);
  }

  /** Name and contact number. The sign in email changes only through the verified flow below. */
  async updateMe(userId: string, patch: { name?: string; phone?: string | null }) {
    if (Object.keys(patch).length) await this.db.update(users).set(patch).where(eq(users.id, userId));
    return this.me(userId);
  }

  /**
   * Sends a code to confirm an email address (the current one, or a new sign in
   * email). One pending code per user. A new address takes the password: whoever
   * holds the sign in email can reset the password, so without it a borrowed
   * session would be enough to take the account over for good.
   */
  async requestEmailOtp(userId: string, rawEmail: string, password?: string) {
    const email = normalizeEmail(rawEmail);
    const [user] = await this.db.select({ email: users.email, passwordHash: users.passwordHash }).from(users).where(eq(users.id, userId));
    if (!user) throw notFound("User");
    if (email !== normalizeEmail(user.email)) {
      if (!password) throw forbidden("Enter your password to change your sign in email.", "PASSWORD_REQUIRED");
      if (!(await this.passwordMatches(userId, user.passwordHash, password))) throw forbidden("That password is not right.", "PASSWORD_INCORRECT");
    }
    await this.limit(`email-otp:req:${userId}`, CODE_REQUESTS_PER_WINDOW, "Too many codes requested. Please try again in 15 minutes.", "OTP_RATE_LIMITED");
    await this.assertEmailFree(userId, email);

    const code = newCode();
    const challengeId = `${userId}:${email}`;
    await this.redis.set(`email-otp:${userId}`, JSON.stringify({ email, hash: hashCode(challengeId, code), attempts: 0 }), "EX", CODE_TTL_SECONDS);
    await this.email.send(emailVerificationEmail(email, code, CODE_TTL_SECONDS / 60));
    return {
      email: maskEmail(email),
      expiresAt: new Date(this.clock.now().getTime() + CODE_TTL_SECONDS * 1000).toISOString(),
      resendAfterSeconds: RESEND_AFTER_SECONDS,
      ...(devToolsEnabled() ? { devCode: code } : {}),
    };
  }

  async verifyEmailOtp(userId: string, code: string) {
    const key = `email-otp:${userId}`;
    const expired = () => new ApiError(400, "OTP_EXPIRED", "This code has expired. Request a new one.");
    const pending = await this.takeCodeTry<{ email: string; hash: string; attempts: number }>(key);
    if (!pending) throw expired();
    if (pending.attempts >= CODE_MAX_ATTEMPTS) throw new ApiError(429, "OTP_LOCKED", "Too many wrong attempts. Request a new code.");
    const expected = Buffer.from(pending.hash, "hex");
    const given = Buffer.from(hashCode(`${userId}:${pending.email}`, code), "hex");
    if (!timingSafeEqual(expected, given)) {
      const left = CODE_MAX_ATTEMPTS - pending.attempts - 1;
      throw new ApiError(400, "OTP_INCORRECT", left > 0 ? `That code is not right. ${left} attempts left.` : "Too many wrong attempts. Request a new code.");
    }
    if (!(await this.redis.del(key))) throw expired();
    await this.assertEmailFree(userId, pending.email);
    const [before] = await this.db.select({ email: users.email }).from(users).where(eq(users.id, userId));
    await this.db
      .update(users)
      .set({ email: pending.email, emailVerifiedAt: this.clock.now() })
      .where(eq(users.id, userId))
      .catch((e: unknown) => {
        throw isUniqueViolation(e) ? conflict("EMAIL_TAKEN", "Another account already uses this email.") : e;
      });
    if (before && normalizeEmail(before.email) !== pending.email) {
      // a reset code already sent to the old address must not open the account any more
      await this.redis.del(`pwreset:${userId}`);
      await this.email.send(emailChangedEmail(before.email, maskEmail(pending.email))).catch((e: Error) => this.logger.warn(`Email changed notice not sent: ${e.message}`));
    }
    return this.me(userId);
  }

  private async assertEmailFree(userId: string, email: string) {
    const [other] = await this.db.select({ id: users.id }).from(users).where(and(sameEmail(email), ne(users.id, userId)));
    if (other) throw conflict("EMAIL_TAKEN", "Another account already uses this email.");
  }
}
