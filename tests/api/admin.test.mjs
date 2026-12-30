import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { requireAdmin } from "../../src/lib/api.ts";
import { authAdmin, endpoint, key, ok, register, signIn, sql } from "../local/helpers.mjs";
import { call, refused, tokenOf } from "./call.mjs";

process.env.AMPLIFY_BACKEND_URL = endpoint;
process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY = key;

// Runs the check here, against the same database, to also cover what no route uses yet.
const enter = async (user, options) => requireAdmin(new Request("http://localhost/api/v1/test", {
  headers: { Authorization: "Bearer " + await tokenOf(user) },
}), options);
const refusal = (status, code) => (error) => error.status === status && error.code === code;

async function makeAdmin() {
  const user = await register();
  await call(user, "/api/v1/me");
  await sql(`insert into staff_members (user_id, created_by) values ('${user.id}', '${user.id}')`);
  return user;
}
const usage = (user) => sql(`select extract(epoch from now() - started_at)::int as age, extract(epoch from now() - last_used_at)::int as idle
  from admin_sessions where staff_user_id = '${user.id}' order by started_at`);
/** Moves the clock of every session of an Admin. */
const age = (user, started, used) => sql(`update admin_sessions set started_at = now() - interval '${started}',
  last_used_at = now() - interval '${used}' where staff_user_id = '${user.id}'`);
const liveSessions = async (user) => (await ok(authAdmin.listUserSessions({ userId: user.id }))).sessions.length;

test("an Admin session is recorded and renewed at most once a minute", async () => {
  const admin = await makeAdmin();
  assert.equal((await call(admin, "/api/v1/me")).body.is_admin, true);
  assert.equal((await usage(admin)).length, 1);
  await age(admin, "2 hours", "50 seconds");
  await call(admin, "/api/v1/me");
  assert.ok((await usage(admin))[0].idle >= 50);
  await age(admin, "2 hours", "29 minutes");
  assert.equal((await call(admin, "/api/v1/me")).status, 200);
  const [{ age: seconds, idle }] = await usage(admin);
  assert.ok(idle < 30 && seconds >= 7200, "use renews the idle time, not the 8 hours");
});

for (const [name, started, used] of [["30 idle minutes", "31 minutes", "30 minutes"], ["8 hours of use", "8 hours", "1 second"]]) {
  test(`an Admin session ends after ${name}`, async () => {
    const admin = await makeAdmin();
    await call(admin, "/api/v1/me");
    assert.equal(await liveSessions(admin), 1);
    await age(admin, started, used);
    refused(await call(admin, "/api/v1/me"), 401, "unauthenticated");
    assert.equal(await liveSessions(admin), 0, "the session also ends in Amplify Auth");
    refused(await call(admin, "/api/v1/me"), 401, "unauthenticated");
    const again = await signIn(admin.email);
    assert.equal((await call(again, "/api/v1/me")).body.is_admin, true);
  });
}

test("someone who becomes an Admin with an old session signs in again", async () => {
  const admin = await makeAdmin();
  const [row] = await sql(`select outcome from use_admin_session('${admin.id}', '${randomUUID()}', now() - interval '31 minutes')`);
  assert.equal(row.outcome, "expired");
});

test("limits do not touch other people or a disabled Admin", async () => {
  const user = await register();
  await call(user, "/api/v1/me");
  await assert.rejects(enter(user), refusal(403, "not_admin"));
  assert.deepEqual(await usage(user), []);
  const former = await makeAdmin();
  await enter(former);
  await age(former, "9 hours", "9 hours");
  await sql(`update staff_members set status = 'disabled' where user_id = '${former.id}'`);
  assert.equal((await call(former, "/api/v1/me")).body.is_admin, false);
  await assert.rejects(enter(former), refusal(403, "not_admin"));
});

test("a sensitive action needs a sign-in from the last 10 minutes", async () => {
  const admin = await makeAdmin();
  assert.equal((await enter(admin, { sensitive: true })).userId, admin.id);
  await age(admin, "10 minutes", "1 second");
  await enter(admin);
  await assert.rejects(enter(admin, { sensitive: true }), refusal(403, "identification_required"));
  const identified = await signIn(admin.email);
  await enter(identified, { sensitive: true });
  await assert.rejects(enter(admin, { sensitive: true }), refusal(403, "identification_required"), "only that session");
});

test("an Admin lists the refunds, and those that failed", async () => {
  const [admin, user] = await Promise.all([makeAdmin(), register()]);
  const path = "/api/v1/admin/refunds";
  refused(await call(null, path), 401, "unauthenticated");
  refused(await call(user, path), 403, "not_admin");
  refused(await call(admin, `${path}?status=lost`), 400, "invalid_status");

  const movement = async (kind, status, amount, reverses) => {
    const [{ id }] = await sql(`insert into money_movements
      (kind, status, amount_cents, currency, stripe_object_id, idempotency_key, occurred_at, reverses_movement_id)
      values ('${kind}', '${status}', ${amount}, 'MXN', '${kind}_${randomUUID()}', '${randomUUID()}', now(),
        ${reverses ? `'${reverses}'` : "null"}) returning id`);
    return id;
  };
  const charge = await movement("charge", "succeeded", 5000);
  const failedCharge = await movement("charge", "failed", 7000);
  const returned = await movement("refund", "succeeded", 1000, charge);
  const failed = await movement("refund", "failed", 2000, charge);
  // Other tests can add refunds at the same time.
  const list = async (query = "") => {
    const { status, body } = await call(admin, path + query);
    assert.equal(status, 200, JSON.stringify(body));
    return body.refunds.filter(({ id }) => [charge, failedCharge, returned, failed].includes(id));
  };
  assert.deepEqual((await list()).map(({ id }) => id), [failed, returned]);
  const [only, ...others] = await list("?status=failed");
  assert.deepEqual(others, []);
  assert.deepEqual([only.id, only.amount_cents, only.currency, only.status, only.charge.id, only.charge.amount_cents],
    [failed, 2000, "MXN", "failed", charge, 5000]);
  assert.deepEqual(Object.keys(only).sort(),
    ["amount_cents", "charge", "created_at", "currency", "id", "occurred_at", "status", "stripe_object_id"]);
});
