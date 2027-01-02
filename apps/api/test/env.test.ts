import { describe, expect, it } from "vitest";
import { devToolsEnabled, parseEnv } from "../src/config/env.js";

const base = { JWT_SECRET: "x".repeat(32), PAYMENTS_WEBHOOK_SECRET: "y".repeat(16) };

describe("NODE_ENV", () => {
  it("is required, with no default", () => {
    expect(() => parseEnv({ ...base })).toThrow(/NODE_ENV/);
  });
  it("rejects values it does not know", () => {
    expect(() => parseEnv({ ...base, NODE_ENV: "staging" })).toThrow(/NODE_ENV/);
  });
  it("accepts development", () => {
    expect(parseEnv({ ...base, NODE_ENV: "development" }).NODE_ENV).toBe("development");
  });
  it("enables dev tools only in development", () => {
    expect(devToolsEnabled()).toBe(false); // vitest runs as NODE_ENV=test
  });
});

describe("TRUST_PROXY", () => {
  const trust = (value?: string) => parseEnv({ ...base, NODE_ENV: "development", TRUST_PROXY: value }).TRUST_PROXY;
  it("defaults to loopback", () => {
    expect(trust()).toEqual(["loopback"]);
  });
  it("reads the forms Express accepts", () => {
    expect(trust("true")).toBe(true);
    expect(trust("false")).toBe(false);
    expect(trust("2")).toBe(2);
    expect(trust("loopback, 10.0.0.0/8,192.168.1.7, fd00::/8, 172.16.0.0/255.240.0.0")).toEqual(["loopback", "10.0.0.0/8", "192.168.1.7", "fd00::/8", "172.16.0.0/255.240.0.0"]);
  });
  it("refuses what Express would not understand", () => {
    for (const bad of ["yes", "10.0.0.0/33", "10.0.0", "loopback,", "fd00::/129", "-1"]) expect(() => trust(bad), bad).toThrow(/TRUST_PROXY/);
  });
});

describe("datastore TLS in production", () => {
  const prod = (extra: Record<string, string>) =>
    parseEnv({ ...base, NODE_ENV: "production", EMAIL_PROVIDER: "smtp", SMTP_HOST: "smtp.example.com", EMAIL_FROM: "AltasGoods <no-reply@altasgoods.in>", ...extra });

  it("refuses a remote database reached in the clear", () => {
    expect(() => prod({ DATABASE_URL: "postgres://user:pw@db.example.com:5432/altasgoods" })).toThrow(/DATABASE_URL/);
  });
  it("accepts a remote database with sslmode", () => {
    expect(prod({ DATABASE_URL: "postgres://user:pw@db.example.com:5432/altasgoods?sslmode=verify-full" }).DATABASE_URL).toMatch(/verify-full/);
    expect(prod({ DATABASE_URL: "postgres://user:pw@db.example.com:5432/altasgoods?sslmode=require" }).DATABASE_URL).toMatch(/require/);
  });
  it("leaves a datastore on this host alone", () => {
    expect(prod({ DATABASE_URL: "postgres://localhost:5432/altasgoods", REDIS_URL: "redis://127.0.0.1:6379/0" }).REDIS_URL).toBe("redis://127.0.0.1:6379/0");
  });
  it("refuses a remote Redis reached in the clear, and accepts rediss://", () => {
    expect(() => prod({ DATABASE_URL: "postgres://localhost:5432/altasgoods", REDIS_URL: "redis://cache.example.com:6379/0" })).toThrow(/REDIS_URL/);
    expect(prod({ DATABASE_URL: "postgres://localhost:5432/altasgoods", REDIS_URL: "rediss://cache.example.com:6379/0" }).REDIS_URL).toMatch(/^rediss:/);
  });
});

describe("example secrets", () => {
  const live = { ...base, NODE_ENV: "production", EMAIL_PROVIDER: "smtp", SMTP_HOST: "smtp.example.com", EMAIL_FROM: "AltasGoods <no-reply@altasgoods.in>" };
  it("are refused in production: they are published in .env.example", () => {
    expect(() => parseEnv({ ...live, JWT_SECRET: "change-me-to-a-long-random-string-of-at-least-32-chars" })).toThrow(/JWT_SECRET/);
    expect(() => parseEnv({ ...live, PAYMENTS_WEBHOOK_SECRET: "change-me-sandbox-webhook-secret" })).toThrow(/PAYMENTS_WEBHOOK_SECRET/);
    expect(parseEnv(live).NODE_ENV).toBe("production");
  });
  it("still start a development copy", () => {
    expect(parseEnv({ ...base, NODE_ENV: "development", JWT_SECRET: "change-me-to-a-long-random-string-of-at-least-32-chars" }).NODE_ENV).toBe("development");
  });
});
