import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { env } from "../src/config/env.js";
import { EMAIL_PROVIDER } from "../src/common/tokens.js";
import { careAgentEmail, DEMO_SUPERVISOR_EMAIL } from "../src/db/demo.js";
import { createDb } from "../src/db/client.js";
import { samplePdf } from "../src/db/sample-files.js";
import { supportAttachments, users } from "../src/db/schema.js";
import type { EmailMessage, EmailProvider } from "../src/modules/auth/email.provider.js";
import { createTestApp, DEMO_CUSTOMER, DEMO_STAFF, signIn, signUp, testIp, type TestContext } from "./helpers.js";

/** Attacks the store has to shrug off. Each one worked before the code that stops it was written. */

class Outbox implements EmailProvider {
  sent: EmailMessage[] = [];
  async send(message: EmailMessage) {
    this.sent.push(message);
  }
  last(to: string) {
    return this.sent.filter((m) => m.to === to).at(-1);
  }
  codeFor(to: string) {
    return this.last(to)?.text.match(/\b\d{6}\b/)?.[0] ?? "";
  }
}

const outbox = new Outbox();
const { db, pool } = createDb(env().TEST_DATABASE_URL);
let t: TestContext;

beforeAll(async () => {
  t = await createTestApp([{ provide: EMAIL_PROVIDER, useValue: outbox }]);
});
afterAll(async () => {
  await pool.end();
  await t.close();
});
beforeEach(() => {
  outbox.sent = [];
});

const times = <T>(n: number, fn: (i: number) => Promise<T>) => Promise.all(Array.from({ length: n }, (_, i) => fn(i)));
const wrongCode = (right: string, i: number) => String((Number(right) + 1 + i) % 1_000_000).padStart(6, "0");

describe("guessing many at once", () => {
  it("allows five tries at a password reset code, however many arrive together", async () => {
    const email = "race.reset@example.com";
    await signUp(t.http, email);
    await t.http.post("/v1/auth/password/forgot").set("X-Forwarded-For", testIp()).send({ email }).expect(200);
    const code = outbox.codeFor(email);
    const answers = await times(40, (i) => t.http.post("/v1/auth/password/reset").send({ email, code: wrongCode(code, i), password: "attacker-password" }));
    expect(answers.filter((r) => r.body.code === "OTP_INCORRECT")).toHaveLength(5);
    expect(answers.filter((r) => r.body.code === "OTP_LOCKED")).toHaveLength(35);
    // even the right code is refused once the tries are spent
    await t.http.post("/v1/auth/password/reset").send({ email, code, password: "attacker-password" }).expect(429);
  });

  it("accepts a reset code once, even when it is sent twice at the same moment", async () => {
    const email = "race.twice@example.com";
    await signUp(t.http, email);
    await t.http.post("/v1/auth/password/forgot").set("X-Forwarded-For", testIp()).send({ email }).expect(200);
    const code = outbox.codeFor(email);
    const answers = await times(4, (i) => t.http.post("/v1/auth/password/reset").send({ email, code, password: `new-password-${i}` }));
    expect(answers.filter((r) => r.status === 200)).toHaveLength(1);
  });

  it("allows five tries at an email confirmation code, however many arrive together", async () => {
    const email = "race.verify@example.com";
    const { auth } = await signUp(t.http, email);
    await t.http.post("/v1/me/email/otp").set(auth).send({ email }).expect(200);
    const code = outbox.codeFor(email);
    const answers = await times(40, (i) => t.http.post("/v1/me/email/verify").set(auth).send({ code: wrongCode(code, i) }));
    expect(answers.filter((r) => r.body.code === "OTP_INCORRECT")).toHaveLength(5);
  });

  it("checks at most ten passwords for one email and address, however many arrive together", async () => {
    const email = "race.login@example.com";
    await signUp(t.http, email);
    const ip = testIp();
    const answers = await times(40, (i) => t.http.post("/v1/auth/login").set("X-Forwarded-For", ip).send({ email, password: `guess-${i}` }));
    expect(answers.filter((r) => r.status === 401)).toHaveLength(10);
    expect(answers.filter((r) => r.status === 429)).toHaveLength(30);
    // the tries that were refused do not count against the owner signing in from elsewhere
    await t.http.post("/v1/auth/login").set("X-Forwarded-For", testIp()).send({ email, password: "a-long-password" }).expect(200);
  });

  it("does not use up tries when the password is right", async () => {
    const email = "often@example.com";
    await signUp(t.http, email);
    const ip = testIp();
    for (let i = 0; i < 35; i++) await t.http.post("/v1/auth/login").set("X-Forwarded-For", ip).send({ email, password: "a-long-password" }).expect(200);
  });

  it("checks at most ten current passwords from a borrowed session, however many arrive together", async () => {
    const { auth } = await signUp(t.http, "race.change@example.com");
    const answers = await times(30, (i) => t.http.post("/v1/me/password").set(auth).send({ currentPassword: `guess-${i}`, newPassword: "attacker-password" }));
    expect(answers.filter((r) => r.body.code === "PASSWORD_INCORRECT")).toHaveLength(10);
  });
});

describe("taking over an account", () => {
  it("does not hand staff access to whoever registered the address first", async () => {
    const admin = (await signIn(t.http, DEMO_STAFF)).auth;
    const email = "future.manager@example.com";
    // someone signs up with an address that is not theirs; nothing was ever confirmed
    const squatter = await signUp(t.http, email, "Squatter", "squatter-password");
    await t.http.post("/v1/admin/staff").set(admin).send({ name: "Future Manager", email, roles: ["OPS_ADMIN"], mode: "invite" }).expect(201);

    await t.http.post("/v1/auth/login").send({ email, password: "squatter-password" }).expect(401);
    await t.http.post("/v1/auth/refresh").send({ refreshToken: squatter.session.refreshToken }).expect(401);
    await t.http.get("/v1/me").set(squatter.auth).expect(401);

    // the real owner gets in through the link in their inbox
    const token = outbox.last(email)!.text.match(/token=([A-Za-z0-9_-]+)/)![1];
    const accepted = await t.http.post("/v1/auth/invite/accept").send({ token, password: "the-real-manager" }).expect(200);
    expect(accepted.body.user.staffRoles).toEqual(["OPS_ADMIN"]);
  });

  it("asks for the password before moving the account to another email, and tells the old one", async () => {
    const email = "owner@example.com";
    const { auth } = await signUp(t.http, email);
    const bare = await t.http.post("/v1/me/email/otp").set(auth).send({ email: "thief@example.com" }).expect(403);
    expect(bare.body.code).toBe("PASSWORD_REQUIRED");
    const wrong = await t.http.post("/v1/me/email/otp").set(auth).send({ email: "thief@example.com", password: "a-guess" }).expect(403);
    expect(wrong.body.code).toBe("PASSWORD_INCORRECT");
    expect(outbox.sent).toHaveLength(0);

    await t.http.post("/v1/me/email/otp").set(auth).send({ email: "owner.new@example.com", password: "a-long-password" }).expect(200);
    await t.http.post("/v1/me/email/verify").set(auth).send({ code: outbox.codeFor("owner.new@example.com") }).expect(200);
    expect(outbox.last(email)?.subject).toBe("Your AltasGoods sign in email was changed");
  });

  it("confirms the address already on the account without a password", async () => {
    const email = "confirming@example.com";
    const { auth } = await signUp(t.http, email);
    await t.http.post("/v1/me/email/otp").set(auth).send({ email: "Confirming@example.com" }).expect(200);
    await t.http.post("/v1/me/email/verify").set(auth).send({ code: outbox.codeFor(email) }).expect(200);
    // nothing changed, so there is nothing to warn about
    expect(outbox.sent).toHaveLength(1);
  });
});

describe("Care Desk refunds", () => {
  it("counts earlier refunds on the order towards the agent's limit", async () => {
    const shopper = (await signIn(t.http, DEMO_CUSTOMER)).auth;
    const agent = (await signIn(t.http, careAgentEmail(1))).auth; // L1, Rs 2,000
    const supervisor = (await signIn(t.http, DEMO_SUPERVISOR_EMAIL)).auth;
    const addresses = await t.http.get("/v1/me/addresses").set(shopper).expect(200);
    const p = await t.http.get("/v1/products/headphones-studio").expect(200);
    const placed = await t.http
      .post("/v1/orders")
      .set(shopper)
      .set("Idempotency-Key", randomUUID())
      .send({ addressId: addresses.body[0].id, paymentMethod: "UPI", lines: [{ offerId: p.body.offerId, qty: 2, variant: "" }] })
      .expect(201);
    await t.http.post(`/v1/payments/${placed.body.payment.id}/sandbox/complete`).set(shopper).send({ outcome: "SUCCESS" }).expect(200);

    const ticket = async () =>
      (await t.http.post("/v1/me/support/tickets").set(shopper).send({ subject: "Faulty headphones", category: "Product quality", orderId: placed.body.order.id, body: "They do not turn on." }).expect(201)).body.id as string;
    const refund = async (id: string, amountPaise: number) => {
      const r = await t.http.post(`/v1/support/tickets/${id}/actions`).set(agent).send({ kind: "REFUND", amountPaise, destination: "SOURCE", reason: "damaged" }).expect(200);
      return r.body.actions.at(-1) as { id: string; status: string };
    };
    const first = await ticket();
    expect((await refund(first, 150_000)).status).toBe("PROCESSING");
    // Rs 1,500 more would make Rs 3,000 on the order: a supervisor decides
    const second = await refund(first, 150_000);
    expect(second.status).toBe("PENDING_APPROVAL");
    // a second ticket on the same order does not start a new allowance
    expect((await refund(await ticket(), 100_000)).status).toBe("PENDING_APPROVAL");
    // what a supervisor approved does not use up the agent's allowance
    await t.http.post(`/v1/support/actions/${second.id}/approve`).set(supervisor).send({}).expect(200);
    expect((await refund(first, 50_000)).status).toBe("PROCESSING");
  });
});

describe("malformed and oversized input", () => {
  it("answers a webhook signature with odd characters as a wrong signature", async () => {
    const r = await t.http.post("/v1/payments/webhooks/sandbox").set("x-sandbox-signature", "é".repeat(32)).send({ id: "evt_x" });
    expect(r.status).toBe(401);
    expect(r.body.code).toBe("WEBHOOK_SIGNATURE_INVALID");
  });

  it("limits how many files a shopper can leave on a ticket without sending them", async () => {
    const { auth, session } = await signUp(t.http, "hoarder@example.com");
    const ticket = await t.http.post("/v1/me/support/tickets").set(auth).send({ subject: "A question", category: "Other", body: "Hello there" }).expect(201);
    const file = samplePdf("x");
    const url = `/v1/me/support/tickets/${ticket.body.id}/attachments`;
    const ids: string[] = [];
    for (let i = 0; i < 25; i++) ids.push((await t.http.post(url).set(auth).attach("file", file, "a.pdf").expect(201)).body.id);
    const over = await t.http.post(url).set(auth).attach("file", file, "a.pdf").expect(409);
    expect(over.body.code).toBe("TOO_MANY_FILES");
    // sending some makes room again
    await t.http.post(`/v1/me/support/tickets/${ticket.body.id}/messages`).set(auth).send({ body: "Here they are", attachmentIds: ids.slice(0, 5) }).expect(200);
    await t.http.post(url).set(auth).attach("file", file, "a.pdf").expect(201);
    expect(await db.$count(supportAttachments, eq(supportAttachments.uploadedById, session.user.id))).toBe(26);
  });
});

describe("the account itself", () => {
  it("keeps the password of a shopper who confirmed their address when they become staff", async () => {
    const admin = (await signIn(t.http, DEMO_STAFF)).auth;
    const email = "confirmed.shopper@example.com";
    await signUp(t.http, email, "Confirmed Shopper", "shopper-password-1");
    await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.email, email));
    await t.http.post("/v1/admin/staff").set(admin).send({ name: "Confirmed Shopper", email, roles: ["SUPPORT_AGENT"], mode: "invite" }).expect(201);
    expect((await signIn(t.http, email, "shopper-password-1")).session.user.staffRoles).toEqual(["SUPPORT_AGENT"]);
  });
});
