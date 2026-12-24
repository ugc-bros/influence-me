import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { rm, writeFile } from "node:fs/promises";
import { test } from "node:test";
import { call, refused } from "../api/call.mjs";
import { ok, register, sql } from "../local/helpers.mjs";

// Publishing a version blocks every account of the stack until it is removed, so this
// suite cannot run at the same time as the others.
async function publish(t, { published = "now()", hash } = {}) {
  const file = `test-${randomUUID()}.md`;
  const content = "# Términos de prueba\n\nTexto ficticio.\n";
  const path = new URL("../../legal/" + file, import.meta.url);
  await writeFile(path, content);
  t.after(async () => {
    await sql(`delete from terms_acceptances where template_version_id in (select id from legal_template_versions where file_key = '${file}');
      delete from legal_template_versions where file_key = '${file}'`);
    await rm(path);
  });
  const [version] = await sql(`insert into legal_template_versions (template_id, version, file_key, sha256, published_at)
    select t.id, coalesce((select max(version) from legal_template_versions v where v.template_id = t.id), 0) + 1, '${file}',
      '${hash ?? createHash("sha256").update(content).digest("hex")}', ${published}
      from legal_templates t where key = 'platform_terms' returning id, version`);
  return { id: version.id, version: Number(version.version), content };
}
/** Moves the versions of the migrations out of the way, or back. */
const shift = (sign) => sql(`update legal_template_versions set published_at = published_at ${sign} interval '100 years'
  where file_key like 'platform_terms-%'`);
const accept = (user, id, headers) => call(user, "/api/v1/me/terms-acceptances", {
  method: "POST", body: { template_version_id: id }, headers: { "User-Agent": "Terms test", ...headers },
});

test("terms block an account until it accepts the current version", async (t) => {
  const [user, other] = await Promise.all([1, 2].map(() => register({ terms: false })));
  const brand = "/api/v1/brands/" + randomUUID();
  const profile = { id: user.id, role: "brand", display_name: "Test" };
  const reads = async () => [
    (await ok(user.client.from("profiles").select("id"))).length,
    (await ok(user.client.from("plans").select("key"))).length,
    (await ok(user.client.from("creator_profiles").select("id").eq("owner_id", user.id))).length,
  ];

  await t.test("the version of the migrations is the current one", async () => {
    const { status, body } = await call(null, "/api/v1/terms");
    assert.equal(status, 200, "its file must match the published hash");
    assert.ok(body.content);
    refused(await call(user, brand), 403, "terms_pending");
  });

  await t.test("nothing is asked while no version is published", async (t) => {
    await shift("+");
    t.after(() => shift("-"));
    await publish(t, { published: "now() + interval '1 day'" });
    refused(await call(null, "/api/v1/terms"), 404, "terms_not_published");
    refused(await accept(user, randomUUID()), 404, "terms_not_published");
    refused(await call(user, brand), 404, "brand_not_found");
    await ok(user.client.from("profiles").insert(profile));
    await ok(user.client.from("creator_profiles").insert({
      owner_id: user.id, is_public: false, handle: "test-" + randomUUID().slice(0, 18),
      display_name: "Private", location: "Test", age_range: "25-34",
    }));
    assert.deepEqual(await reads(), [1, 3, 1]);
  });

  const first = await publish(t);
  await t.test("anyone reads the current version", async () => {
    const { status, body } = await call(null, "/api/v1/terms");
    assert.equal(status, 200);
    const { published_at, ...rest } = body;
    assert.deepEqual(rest, { template_version_id: first.id, version: first.version, content: first.content });
    assert.ok(Date.parse(published_at) <= Date.now());
  });

  await t.test("routes and row policies hold the block", async () => {
    refused(await call(user, brand), 403, "terms_pending");
    refused(await call(null, brand), 401, "unauthenticated");
    assert.equal((await call(user, "/api/storage/videos/" + randomUUID())).status, 403);
    assert.equal((await call(user, "/api/v1/me")).status, 200);
    assert.deepEqual(await reads(), [0, 0, 0]);
    // The backend reports a row refused by a policy as a conflict.
    assert.equal((await user.client.from("workspace_campaigns").insert({ title: "Test", format: "canvas" })).error?.code, "WRITE_CONFLICT");
    assert.deepEqual(await sql(`select id from workspace_campaigns where owner_id = '${user.id}'`), []);
    assert.deepEqual(await ok(user.client.from("profiles").update({ display_name: "New" }).eq("id", user.id).select("id")), []);
    assert.equal((await ok(user.client.from("users").select("id"))).length, 1);
    assert.equal((await user.client.from("terms_acceptances")
      .insert({ user_id: user.id, template_version_id: first.id, ip: "203.0.113.7", user_agent: "x" })).error?.code, "42501");
  });

  await t.test("accepting once is enough and keeps the evidence", async () => {
    refused(await accept(null, first.id), 401, "unauthenticated");
    for (const id of [randomUUID(), "old", undefined]) refused(await accept(user, id), 409, "terms_outdated");
    refused(await accept(user, 7), 400, "invalid_body");
    refused(await call(user, "/api/v1/me/terms-acceptances", { method: "POST", body: "{" }), 400, "invalid_body");
    const saved = await accept(user, first.id.toUpperCase(), { "X-Forwarded-For": "198.51.100.1, 203.0.113.7" });
    assert.equal(saved.status, 201);
    assert.deepEqual(Object.keys(saved.body).sort(), ["accepted_at", "template_version_id"]);
    assert.equal(saved.body.template_version_id, first.id);
    const repeated = await accept(user, first.id);
    assert.equal(repeated.status, 201);
    assert.deepEqual(repeated.body, saved.body);
    assert.deepEqual(await sql(`select host(ip) as ip, user_agent, brand_id from terms_acceptances where user_id = '${user.id}'`),
      [{ ip: "203.0.113.7", user_agent: "Terms test", brand_id: null }]);
    refused(await call(user, brand), 404, "brand_not_found");
    assert.deepEqual(await reads(), [1, 3, 1]);
    refused(await call(other, brand), 403, "terms_pending");
  });

  await t.test("a new version asks again", async (t) => {
    const second = await publish(t);
    refused(await call(user, brand), 403, "terms_pending");
    assert.deepEqual(await reads(), [0, 0, 0]);
    refused(await accept(user, first.id), 409, "terms_outdated");
    assert.equal((await accept(user, second.id)).status, 201);
    refused(await call(user, brand), 404, "brand_not_found");
  });

  await t.test("a text other than the published one is not shown", async (t) => {
    await publish(t, { hash: "0".repeat(64) });
    refused(await call(null, "/api/v1/terms"), 500, "internal");
  });
});
