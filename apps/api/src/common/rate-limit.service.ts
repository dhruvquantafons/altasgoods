import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { RateLimitError } from "./errors.js";
import { REDIS } from "./tokens.js";

/** INCR, then EXPIRE whenever the key has none (new, or left without one by a crash): atomic in Redis. */
const COUNT_SCRIPT = `
local count = redis.call("INCR", KEYS[1])
if redis.call("TTL", KEYS[1]) < 0 then redis.call("EXPIRE", KEYS[1], ARGV[1]) end
return count`;

/** GET for each key (KEYS[i], window ARGV[i]); a key that exists without an expiry gets its window. */
const PEEK_SCRIPT = `
local out = {}
for i, key in ipairs(KEYS) do
  local v = redis.call("GET", key)
  if v and redis.call("TTL", key) == -1 then redis.call("EXPIRE", key, ARGV[i]) end
  out[i] = v or false
end
return out`;

/** Every rate limit key this service writes starts with this, so the dev reset can find them. */
export const RATE_LIMIT_PREFIX = "rl";

export const FIFTEEN_MINUTES = 15 * 60;
export const ONE_HOUR = 3600;

/** How long to wait, in words, for a message a shopper reads. */
export function waitMessage(seconds: number) {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

/**
 * Counts requests in a fixed window, in Redis, shared by the sign-in limits and
 * the per-route throttle. Counting and expiry happen in one Lua step, so a crash
 * between them cannot leave a key with no TTL and lock someone out for good; a
 * key found without an expiry is given its window back (self healing).
 */
@Injectable()
export class RateLimitService {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  /** Adds one to the key's count and returns it. */
  async count(key: string, window: number) {
    return Number(await this.redis.eval(COUNT_SCRIPT, 1, key, window));
  }

  /** Reads counts without adding to them. */
  async peek(limits: { key: string; window: number }[]) {
    const counts = (await this.redis.eval(PEEK_SCRIPT, limits.length, ...limits.map((l) => l.key), ...limits.map((l) => l.window))) as (string | null)[];
    return counts.map(Number);
  }

  /** Seconds until the key's window ends. */
  async secondsLeft(key: string, window: number) {
    const ttl = await this.redis.ttl(key);
    return ttl > 0 ? ttl : window;
  }

  async clear(...keys: string[]) {
    if (keys.length) await this.redis.del(...keys);
  }

  /** Counts a request against a window and refuses once it is over the limit. */
  async limit(key: string, max: number, message: string, code = "RATE_LIMITED", window = FIFTEEN_MINUTES) {
    const count = await this.count(key, window);
    if (count > max) throw new RateLimitError(code, message, await this.secondsLeft(key, window));
  }

  /**
   * Refuses when a counted request is already at its limit, without adding to
   * it. Used by the route throttle, which should not punish a caller for the
   * request it is refusing.
   */
  async take(name: string, principal: string, max: number, window: number, message: string) {
    const key = `${RATE_LIMIT_PREFIX}:${name}:${principal}`;
    const [used] = await this.peek([{ key, window }]);
    if (used! >= max) {
      const wait = await this.secondsLeft(key, window);
      throw new RateLimitError("RATE_LIMITED", `${message} Please wait ${waitMessage(wait)}.`, wait);
    }
    await this.count(key, window);
  }
}
