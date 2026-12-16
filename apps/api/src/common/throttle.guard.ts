import { Inject, Injectable, SetMetadata, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { clientKey } from "../modules/auth/client-ip.js";
import type { AuthedRequest } from "../modules/auth/auth.guard.js";
import { FIFTEEN_MINUTES, RateLimitService } from "./rate-limit.service.js";

const THROTTLE = "throttle";

export interface ThrottleRule {
  /** Key name for this route's bucket; keep it stable, it is part of the Redis key. */
  name: string;
  /** How many requests one caller may make in the window. */
  max: number;
  /** Window in seconds. */
  window?: number;
  /** What the shopper is told. "Please wait N minutes." is added. */
  message?: string;
}

/**
 * Caps how often one caller may use a route. Only for routes where repetition
 * costs something real: bytes we store, email or courier calls we pay for,
 * queries that scan, and answers that reveal whether a guess was right.
 *
 * Signed-in callers are counted per account, so one shopper cannot spend
 * another's allowance; signed-out ones per client address (see TRUST_PROXY).
 * Sign-in, sign-up and reset codes keep their own counters in AuthService,
 * which are stricter and count failures rather than requests.
 */
export const Throttle = (rule: ThrottleRule) => SetMetadata(THROTTLE, rule);

@Injectable()
export class ThrottleGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    const rule = this.reflector.getAllAndOverride<ThrottleRule | undefined>(THROTTLE, [ctx.getHandler(), ctx.getClass()]);
    if (!rule) return true;
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    // staff are doing their job; their actions are in the audit log, not rationed
    if (req.user?.staff.length) return true;
    const principal = req.user ? `u:${req.user.id}` : `ip:${clientKey(req.ip)}`;
    await this.limits.take(rule.name, principal, rule.max, rule.window ?? FIFTEEN_MINUTES, rule.message ?? "Too many requests.");
    return true;
  }
}
