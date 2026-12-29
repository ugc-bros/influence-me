import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { promisify } from "node:util";
import { ok, register, signIn, sql } from "../local/helpers.mjs";
import { call, refused } from "./call.mjs";

const rows = (email) => sql(`select id, email, display_name, status from users where lower(email) = '${email}' order by created_at`);
// Not local(), which stops every test of the process until aws ends.
const deleteAccount = (email) => promisify(execFile)("aws", ["amplifygen3", "local", "backend", "user", "delete", "--email", email, "--yes"]);

test("the first call of an account creates its users row", async () => {
  const user = await register({ terms: false });
  const name = user.email.split("@")[0];
  assert.deepEqual(await rows(user.email), []);
  const answers = await Promise.all([1, 2, 3, 4].map(() => call(user, "/api/v1/me")));
  for (const { status, body } of answers) {
    assert.equal(status, 200);
    assert.deepEqual(body, { id: user.id, email: user.email, display_name: name, is_creator: false, is_admin: false, brands: [] });
  }
  assert.deepEqual(await rows(user.email), [{ id: user.id, email: user.email, display_name: name, status: "active" }]);
  refused(await call(null, "/api/v1/me"), 401, "unauthenticated");
});

test("me lists what the person is, with brands by name", async () => {
  const user = await register();
  await call(user, "/api/v1/me");
  const tag = randomUUID().replaceAll("-", "");
  const ids = ["b", "a"].map(() => randomUUID());
  await sql(`
    insert into creators (user_id, username, display_name, referral_code) values ('${user.id}', 'me_${tag}', 'Ana', '${tag}');
    insert into brands (id, name, country, charge_currency) values
      ('${ids[0]}', 'Zeta', 'MX', 'MXN'), ('${ids[1]}', 'Alfa', 'MX', 'MXN'), ('${randomUUID()}', 'Other', 'MX', 'MXN');
    insert into brand_members (brand_id, user_id, role_id)
      select case key when 'owner' then '${ids[0]}'::uuid else '${ids[1]}'::uuid end, '${user.id}', id
        from brand_roles where brand_id is null;`);
  const { body } = await call(user, "/api/v1/me");
  assert.equal(body.is_creator, true);
  assert.deepEqual(body.brands, [{ id: ids[1], name: "Alfa", role: "member" }, { id: ids[0], name: "Zeta", role: "owner" }]);
});

test("signing up again after deleting the account releases the email", async () => {
  const first = await register();
  await call(first, "/api/v1/me");
  await deleteAccount(first.email);
  const second = await signIn(first.email);
  assert.notEqual(second.id, first.id);
  assert.equal((await call(second, "/api/v1/me")).body.id, second.id);
  assert.deepEqual((await rows(first.email)).map((r) => [r.id, r.status]), [[first.id, "deleted"], [second.id, "active"]]);
});

test("a suspended person stays out, even with a new account", async () => {
  const user = await register();
  await call(user, "/api/v1/me");
  const profile = { id: user.id, role: "brand", display_name: "Test" };
  await ok(user.client.from("profiles").insert(profile));
  await sql(`update users set status = 'suspended' where id = '${user.id}'`);
  refused(await call(user, "/api/v1/me"), 401, "unauthenticated");
  assert.deepEqual(await ok(user.client.from("profiles").select("id")), [], "row policies hold the block too");
  assert.deepEqual(await ok(user.client.from("plans").select("key")), []);

  await deleteAccount(user.email);
  const again = await signIn(user.email);
  refused(await call(again, "/api/v1/me"), 401, "unauthenticated");
  // The backend reports a row refused by a policy as a conflict.
  assert.equal((await again.client.from("profiles").insert({ ...profile, id: again.id })).error?.code, "WRITE_CONFLICT");
  assert.deepEqual(await sql(`select id from profiles where id = '${again.id}'`), []);
  assert.deepEqual((await rows(user.email)).map((r) => r.status), ["suspended"]);
});

test("an email left behind by another live account is brought up to date", async () => {
  const [before, now] = await Promise.all([register(), register({ terms: false })]);
  await call(before, "/api/v1/me");
  // As if the first account had owned this address before changing it.
  await sql(`update users set email = '${now.email}' where id = '${before.id}'`);
  assert.equal((await call(now, "/api/v1/me")).status, 200);
  assert.deepEqual((await rows(before.email)).map((r) => [r.id, r.status]), [[before.id, "active"]]);
});
