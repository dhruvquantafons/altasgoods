import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { RateLimitError } from "./errors.js";
import { REDIS } from "./tokens.js";

/** INCR, then EXPIRE whenever the key has none (new, or left without one by a crash): atomic in Redis. */
const COUNT_SCRIPT = `
local count = redis.call("INCR", KEYS[1])
if redis.call("TTL", KEYS[1]) < 0 then redis.call("EXPIRE", KEYS[1], ARGV[1]) end
return count`;

/**
 * For each key (KEYS[i], limit ARGV[2i-1], window ARGV[2i]): when none is at its
 * limit, adds one to every key and returns 0; otherwise adds nothing and returns
 * the seconds to wait. Checking and counting are one step, so requests arriving
 * together cannot all pass the check before any of them is counted. A key found
 * without an expiry gets its window back.
 */
const RESERVE_SCRIPT = `
local wait = 0
for i, key in ipairs(KEYS) do
  local max, window = tonumber(ARGV[2 * i - 1]), tonumber(ARGV[2 * i])
  local used = tonumber(redis.call("GET", key) or "0")
  if used > 0 and redis.call("TTL", key) < 0 then redis.call("EXPIRE", key, window) end
  if used >= max then wait = math.max(wait, redis.call("TTL", key), 1) end
end
if wait > 0 then return wait end
for i, key in ipairs(KEYS) do
  redis.call("INCR", key)
  if redis.call("TTL", key) < 0 then redis.call("EXPIRE", key, tonumber(ARGV[2 * i])) end
end
return 0`;

/** Takes one back from each key, never below zero. */
const RELEASE_SCRIPT = `
for _, key in ipairs(KEYS) do
  local used = tonumber(redis.call("GET", key) or "0")
  if used > 1 then redis.call("DECR", key) elseif used == 1 then redis.call("DEL", key) end
end
return 0`;

export interface Limit {
  key: string;
  max: number;
  /** Seconds */
  window: number;
}

/** Every rate limit key this service writes starts with this, so the dev reset can find them. */
export const RATE_LIMIT_PREFIX = "rl";

export const FIFTEEN_MINUTES = 15 * 60;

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

  /**
   * Counts one try against every limit, unless one of them is already used up.
   * Returns 0 when the try may go ahead, or the seconds to wait. A refused try
   * is not counted, so a locked out caller cannot push the other limits up.
   */
  async reserve(limits: Limit[]) {
    return Number(await this.redis.eval(RESERVE_SCRIPT, limits.length, ...limits.map((l) => l.key), ...limits.flatMap((l) => [l.max, l.window])));
  }

  /** Gives back a try that should not count after all (the password was right). */
  async release(...keys: string[]) {
    if (keys.length) await this.redis.eval(RELEASE_SCRIPT, keys.length, ...keys);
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
   * Counts a request, or refuses it without counting when the limit is used up.
   * Used by the route throttle, which should not punish a caller for the request
   * it is refusing.
   */
  async take(name: string, principal: string, max: number, window: number, message: string) {
    const key = `${RATE_LIMIT_PREFIX}:${name}:${principal}`;
    const wait = await this.reserve([{ key, max, window }]);
    if (wait) throw new RateLimitError("RATE_LIMITED", `${message} Please wait ${waitMessage(wait)}.`, wait);
  }
}
