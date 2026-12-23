import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { ok, register, sql } from "../local/helpers.mjs";

const origin = process.env.ONSET_TEST_ORIGIN ?? "http://localhost:3000";
assert.match(origin, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);

async function call(user, path, body) {
  const headers = {};
  if (user) headers.Authorization = "Bearer " + (await ok(user.client.auth.getSession())).session.access_token;
  const response = await fetch(origin + path, {
    method: body === undefined ? "GET" : "PATCH", headers, redirect: "error",
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: response.status, headers: response.headers, body: await response.json() };
}
function refused(response, status, code) {
  assert.equal(response.status, status, JSON.stringify(response.body));
  assert.deepEqual(Object.keys(response.body), ["error"]);
  assert.equal(response.body.error.code, code);
  assert.ok(response.body.error.message);
}

test("health reports the running database", async () => {
  const { status, body } = await call(null, "/health");
  assert.equal(status, 200);
  assert.deepEqual(body, { status: "ok", database: "up" });
});

test("a brand is read and changed only by its owner", async (t) => {
  const owner = await register();
  t.after(() => ok(owner.client.auth.signOut()));
  const member = await register();
  t.after(() => ok(member.client.auth.signOut()));
  const other = await register();
  t.after(() => ok(other.client.auth.signOut()));
  const id = randomUUID();
  await sql(`
    insert into users (id, email, display_name)
      select id, email, name from auth."user" where id in ('${owner.id}', '${member.id}');
    insert into brands (id, name, website_url, country, charge_currency, onboarding_step)
      values ('${id}', 'Orbit Notes', 'https://orbit-notes.example', 'MX', 'MXN', 'goal');
    insert into brand_members (brand_id, user_id, role_id)
      select '${id}', case key when 'owner' then '${owner.id}' else '${member.id}' end, id
        from brand_roles where brand_id is null;`);
  const path = "/v1/brands/" + id;
  const saved = {
    id, name: "Orbit Notes", website_url: "https://orbit-notes.example", category: null, logo_file_key: null,
    country: "MX", charge_currency: "MXN", onboarding_step: "goal", status: "onboarding",
  };

  await t.test("with a session", async () => {
    const read = await call(owner, path);
    assert.equal(read.status, 200);
    assert.deepEqual(read.body, saved);
    assert.equal(read.headers.get("cache-control"), "private, no-store");
    saved.name = "Órbita";
    const changed = await call(owner, path, { name: "  Órbita ", category: null });
    assert.equal(changed.status, 200);
    assert.deepEqual(changed.body, saved);
    assert.deepEqual((await call(owner, path, {})).body, saved);
  });

  await t.test("without a session", async () => {
    for (const body of [undefined, { name: "Guest" }]) {
      const response = await call(null, path, body);
      refused(response, 401, "unauthenticated");
      assert.equal(response.headers.get("www-authenticate"), "Bearer");
    }
    const forged = await fetch(origin + path, { headers: { Authorization: "Bearer forged" } });
    assert.equal(forged.status, 401);
  });

  await t.test("with invalid input", async () => {
    refused(await call(owner, "/v1/brands/not-an-id"), 400, "invalid_brand_id");
    refused(await call(owner, path, "{"), 400, "invalid_body");
    refused(await call(owner, path, { name: " " }), 400, "invalid_name");
    refused(await call(owner, path, { website_url: "javascript:alert(1)" }), 400, "invalid_website_url");
    refused(await call(owner, path, { category: 7 }), 400, "invalid_category");
  });

  await t.test("as a member who is not the owner", async () => {
    assert.deepEqual((await call(member, path)).body, saved);
    refused(await call(member, path, { name: "Taken" }), 403, "not_brand_owner");
  });

  await t.test("with another account", async () => {
    refused(await call(other, path), 404, "brand_not_found");
    refused(await call(other, path, { name: "Taken" }), 404, "brand_not_found");
    refused(await call(owner, "/v1/brands/" + randomUUID()), 404, "brand_not_found");
  });
  assert.deepEqual((await call(owner, path)).body, saved, "refused calls change nothing");
});
