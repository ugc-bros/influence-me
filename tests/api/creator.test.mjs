import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { marketSql } from "../fixtures/market.mjs";
import { register, sql } from "../local/helpers.mjs";
import { call, origin, refused, tokenOf } from "./call.mjs";

const tag = () => randomUUID().replaceAll("-", "").slice(0, 20);
const creatorPath = "/api/v1/me/creator", nichesPath = creatorPath + "/niches", privatePath = creatorPath + "/private-details";
const answersPath = creatorPath + "/onboarding";
const socialPath = "/api/v1/me/social-accounts", taxPath = "/api/v1/me/tax-profile";
const send = (method) => (user, path, body) => call(user, path, { method, body });
const post = send("POST"), patch = send("PATCH"), put = send("PUT");

async function newCreator() {
  const user = await register();
  const created = await post(user, creatorPath, { username: tag(), display_name: "Ana" });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  return { ...user, profile: created.body };
}
/** An RFC no other run has used. */
const newRfc = () => "GA" + Array.from({ length: 2 }, () => "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[Math.floor(Math.random() * 26)]).join("")
  + String(Math.floor(Math.random() * 100)).padStart(2, "0") + "0501"
  + Array.from({ length: 2 }, () => Math.floor(Math.random() * 36).toString(36).toUpperCase()).join("") + Math.floor(Math.random() * 10);

test("catalogs are public, active and in Spanish order", async () => {
  for (const name of ["niches", "sectors", "formats"]) {
    const { status, body } = await call(null, "/api/v1/" + name);
    assert.equal(status, 200);
    assert.deepEqual(Object.keys(body), [name]);
    const active = await sql(`select id, key, name from ${name} where is_active`);
    const compare = new Intl.Collator("es").compare;
    assert.deepEqual(body[name], active.sort((a, b) => compare(a.name, b.name) || (a.id < b.id ? -1 : 1)));
  }
  const names = (await call(null, "/api/v1/formats")).body.formats.map((format) => format.name);
  assert.ok(names.indexOf("Antes y después") < names.indexOf("ASMR"));
});

test("every creator route needs a session, the terms and a creator profile", async () => {
  const [pending, person] = await Promise.all([register({ terms: false }), register()]);
  const routes = [["GET", creatorPath], ["PATCH", creatorPath], ["GET", privatePath], ["PUT", privatePath],
    ["PUT", nichesPath], ["PUT", socialPath], ["GET", taxPath], ["PUT", taxPath], ["GET", answersPath], ["PATCH", answersPath]];
  for (const [method, path] of [["POST", creatorPath], ...routes]) {
    const body = method === "GET" ? undefined : "{";
    refused(await call(null, path, { method, body }), 401, "unauthenticated");
    refused(await call(pending, path, { method, body }), 403, "terms_pending");
  }
  // Without a profile the answer is the same whatever the body says.
  for (const [method, path] of routes) {
    refused(await call(person, path, { method, body: method === "GET" ? undefined : "{" }), 403, "not_creator");
  }
});

test("a person creates, reads and edits their creator profile", async () => {
  const user = await register();
  const username = tag();
  for (const [body, code] of [["{", "invalid_body"], [{ username: 7, display_name: "Ana" }, "invalid_body"], [{}, "invalid_username"],
    [{ username }, "invalid_display_name"], [{ username, display_name: "Ana", state: "XXX" }, "invalid_state"]]) {
    refused(await post(user, creatorPath, body), 400, code);
  }
  const created = await post(user, creatorPath, { username: username.toUpperCase(), display_name: " Ana G. ", country: "MX", state: "JAL", languages: ["es", "es"] });
  assert.equal(created.status, 201);
  const { id, referral_code, ...rest } = created.body;
  assert.match(referral_code, /^[A-Z2-7]{10}$/);
  assert.deepEqual(rest, {
    username, display_name: "Ana G.", country: "MX", state: "JAL", languages: ["es"], tagline: null, bio: null, niches: [], social_accounts: [],
    status: "onboarding", level: "bronze", has_rfc: false, academy_certified_at: null,
  });
  assert.deepEqual((await call(user, creatorPath)).body, created.body);
  assert.equal((await call(user, "/api/v1/me")).body.is_creator, true);
  refused(await post(user, creatorPath, { username, display_name: "Ana" }), 409, "already_creator");

  const edited = await patch(user, creatorPath, { bio: " Videos ", display_name: null, state: "", languages: [], status: "active", level: "gold" });
  assert.equal(edited.status, 200);
  assert.deepEqual(edited.body, { ...created.body, bio: "Videos", state: null, languages: [] });
  assert.deepEqual((await patch(user, creatorPath, {})).body, edited.body);
  refused(await patch(user, creatorPath, { username: "a" }), 400, "invalid_username");

  const other = await newCreator();
  refused(await patch(other, creatorPath, { username: username.toUpperCase() }), 409, "username_taken");
  refused(await post(await register(), creatorPath, { username, display_name: "Ana" }), 409, "username_taken");
  assert.deepEqual((await call(user, creatorPath)).body, { ...edited.body, id });
  await sql(`update creators set status = 'banned' where id = '${id}'`);
  assert.equal((await call(user, creatorPath)).body.status, "banned", "any status can enter");
});

test("onboarding answers are saved one at a time", async () => {
  const user = await newCreator();
  assert.deepEqual((await call(user, answersPath)).body, { goal: null, plan: null, plan_months: null });
  assert.deepEqual((await patch(user, answersPath, { goal: "ugc_deals" })).body, { goal: "ugc_deals", plan: null, plan_months: null });
  const all = { goal: "ugc_deals", plan: "pro", plan_months: 6 };
  assert.deepEqual((await patch(user, answersPath, { goal: null, plan: "pro", plan_months: 6 })).body, all);
  refused(await patch(user, answersPath, { plan: "scale" }), 400, "invalid_plan");
  assert.deepEqual((await call(user, answersPath)).body, all);
});

test("a username is free, taken or one's own", async () => {
  const [ana, eva] = [await newCreator(), await register()];
  const { username } = ana.profile;
  const check = (user, name) => call(user, "/api/v1/usernames/" + name);
  assert.deepEqual((await check(ana, username)).body, { username, available: true, suggestions: [] });
  const taken = (await check(eva, username.toUpperCase())).body;
  assert.equal(taken.available, false);
  assert.ok(taken.suggestions.length);
  assert.equal((await check(eva, tag())).body.available, true);
  refused(await check(eva, "ana-ugc"), 400, "invalid_username");
  refused(await check(null, username), 401, "unauthenticated");
});

test("only one of several simultaneous profiles is created", async () => {
  const user = await register();
  const answers = await Promise.all([1, 2, 3].map(() => post(user, creatorPath, { username: tag(), display_name: "Ana" })));
  assert.deepEqual(answers.map((a) => a.status).sort(), [201, 409, 409]);
});

test("niches are replaced as a whole", async (t) => {
  const user = await newCreator();
  const { niches } = (await call(null, "/api/v1/niches")).body;
  const read = async () => (await call(user, creatorPath)).body.niches;
  const [a, b, c] = niches;
  const saved = await fetch(origin + nichesPath, { method: "PUT", headers: { Authorization: "Bearer " + await tokenOf(user) },
    body: JSON.stringify({ niche_ids: [b.id.toUpperCase(), a.id, a.id] }) });
  assert.equal(saved.status, 204);
  assert.equal(await saved.text(), "");
  assert.deepEqual(await read(), [a, b]);

  const inactive = niches.at(-1).id;
  t.after(() => sql(`update niches set is_active = true where id = '${inactive}'`));
  await sql(`insert into creator_niches (creator_id, niche_id) values ('${user.profile.id}', '${inactive}');
    update niches set is_active = false where id = '${inactive}'`);
  assert.ok(!(await call(null, "/api/v1/niches")).body.niches.some((niche) => niche.id === inactive));
  assert.deepEqual(await read(), [a, b], "inactive niches stay out of the profile");
  for (const niche_ids of [undefined, null, ["x"], [c.id, randomUUID()], [c.id, inactive]]) {
    refused(await put(user, nichesPath, { niche_ids }), 400, "invalid_niche_ids");
  }
  refused(await put(user, nichesPath, { niche_ids: "x" }), 400, "invalid_body");
  assert.deepEqual(await read(), [a, b], "refused calls change nothing");

  const set = async (niche_ids) => (await fetch(origin + nichesPath, { method: "PUT",
    headers: { Authorization: "Bearer " + await tokenOf(user) }, body: JSON.stringify({ niche_ids }) })).status;
  assert.deepEqual(await Promise.all([set([a.id, b.id]), set([c.id])]), [204, 204]);
  const names = (await read()).map((n) => n.id).join();
  assert.ok([[a.id, b.id].join(), c.id].includes(names), "two lists never mix");
  assert.equal(await set([]), 204);
  assert.deepEqual(await read(), []);
});

test("social accounts are replaced as a whole, in alphabetical order", async () => {
  const user = await newCreator();
  const account = (platform, handle, url = `https://${platform}.com/${handle}`) => ({ platform, handle, url });
  const set = (social_accounts) => put(user, socialPath, { social_accounts });
  const first = await set([account("youtube", "ana"), account("tiktok", "@Zoe"), account("tiktok", "ana"), account("instagram", "ana_2")]);
  assert.equal(first.status, 200);
  assert.deepEqual(Object.keys(first.body), ["social_accounts"]);
  const saved = first.body.social_accounts;
  assert.deepEqual(saved.map(({ id, ...rest }) => { assert.match(id, /^[0-9a-f-]{36}$/); return rest; }), [
    { ...account("instagram", "ana_2"), verification: "declared" }, { ...account("tiktok", "ana"), verification: "declared" },
    { ...account("tiktok", "zoe", "https://tiktok.com/@Zoe"), verification: "declared" }, { ...account("youtube", "ana"), verification: "declared" },
  ]);
  assert.deepEqual((await call(user, creatorPath)).body.social_accounts, saved);

  for (const [list, code] of [[undefined, "social_accounts"], [[account("tiktok", "ana"), account("tiktok", "@ANA")], "social_accounts"],
    [[null], "platform"], [[account("x", "ana")], "platform"], [[account("tiktok", "a b")], "handle"], [[account("tiktok", "ana", "http://a.mx")], "url"]]) {
    refused(await set(list), 400, "invalid_" + code);
  }
  assert.deepEqual((await call(user, creatorPath)).body.social_accounts, saved, "refused calls change nothing");

  // The platform checked the address of a connected account.
  await sql(`update social_accounts set verification = 'connected' where id = '${saved[0].id}'`);
  const second = await set([account("instagram", "ana_2", "https://otra.mx"), account("tiktok", "ana", "https://nueva.mx"), account("tiktok", "bea")]);
  assert.deepEqual(second.body.social_accounts.map((a) => [a.id, a.url]), [
    [saved[0].id, saved[0].url], [saved[1].id, "https://nueva.mx"], [second.body.social_accounts[2].id, "https://tiktok.com/bea"]]);
  assert.deepEqual((await set([])).body, { social_accounts: [] });
});

test("an account with publications cannot be removed", async () => {
  const people = await Promise.all([0, 1, 2, 3].map(() => register()));
  const [owner, member, creator, admin] = people.map((p) => p.id);
  await sql(marketSql({ tag: tag(), owner, member, creator, admin }));
  const user = people[2];
  const before = (await call(user, creatorPath)).body.social_accounts;
  assert.equal(before.length, 1);
  const added = { platform: "youtube", handle: "ana", url: "https://youtube.com/@ana" };
  refused(await put(user, socialPath, { social_accounts: [added] }), 409, "social_account_in_use");
  assert.deepEqual((await call(user, creatorPath)).body.social_accounts, before);
  const { platform, handle, url } = before[0];
  assert.equal((await put(user, socialPath, { social_accounts: [added, { platform, handle, url }] })).body.social_accounts.length, 2);
});

test("private details are replaced as a whole and need 18 years", async () => {
  const [user, other] = await Promise.all([newCreator(), newCreator()]);
  refused(await call(user, privatePath), 404, "private_details_not_found");
  const details = { legal_first_name: "Ana", legal_last_name: "García", birth_date: "1998-05-01", phone: "33 1234 5678", city: "Zapopan" };
  const saved = await put(user, privatePath, details);
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body, { ...details, phone: "3312345678" });
  assert.deepEqual((await call(user, privatePath)).body, saved.body);
  refused(await call(other, privatePath), 404, "private_details_not_found");

  // As whole days from the database's business day, where 18 years on February 29 fall on March 1.
  const [days] = await sql(`select (today - interval '18 years')::date + 1 as young, (today - interval '18 years')::date as adult,
      today + 1 as future, (today - interval '121 years')::date as ancient
    from (select business_date(now()) today) t`);
  refused(await put(user, privatePath, { ...details, birth_date: days.young.slice(0, 10) }), 400, "underage");
  for (const day of [days.future, days.ancient, "2001-02-29", ""]) {
    refused(await put(user, privatePath, { ...details, birth_date: day.slice(0, 10) }), 400, "invalid_birth_date");
  }
  refused(await put(user, privatePath, { ...details, phone: "1" }), 400, "invalid_phone");
  refused(await put(user, privatePath, {}), 400, "invalid_legal_first_name");
  assert.deepEqual((await call(user, privatePath)).body, saved.body, "refused calls change nothing");

  await sql(`update creator_private_details set identity_verified_at = now() where creator_id = '${user.profile.id}'`);
  const required = { legal_first_name: "Ana", legal_last_name: "García" };
  for (const change of [{ legal_first_name: "Eva" }, { legal_last_name: "Ruiz" }, { birth_date: days.adult.slice(0, 10) }]) {
    refused(await put(user, privatePath, { ...details, ...change }), 409, "identity_verified");
  }
  const again = await put(user, privatePath, { ...required, birth_date: details.birth_date });
  assert.deepEqual(again.body, { ...required, birth_date: details.birth_date, phone: null, city: null });
  const [row] = await sql(`select identity_verified_at from creator_private_details where creator_id = '${user.profile.id}'`);
  assert.ok(row.identity_verified_at);
  assert.doesNotMatch(JSON.stringify((await call(user, creatorPath)).body), /García|legal|birth/);
});

test("the tax profile keeps the first consent and one RFC per creator", async () => {
  const [user, other] = await Promise.all([newCreator(), newCreator()]);
  refused(await call(user, taxPath), 404, "tax_profile_not_found");
  const taxes = { rfc: newRfc(), curp: "GAMA980501MJCRRN09", legal_name: "Ana García", tax_regime: "626", zip_code: "44100" };
  refused(await put(user, taxPath, taxes), 400, "invalid_consent");
  refused(await put(user, taxPath, { ...taxes, consent: true, rfc: "XAXX010101000" }), 400, "invalid_rfc");
  assert.equal((await call(user, creatorPath)).body.has_rfc, false);

  const saved = await put(user, taxPath, { ...taxes, consent: true });
  assert.equal(saved.status, 200);
  const { consented_at, ...rest } = saved.body;
  assert.ok(Date.now() - new Date(consented_at) < 60_000);
  assert.deepEqual(rest, taxes);
  assert.deepEqual((await call(user, taxPath)).body, saved.body);
  assert.equal((await call(user, creatorPath)).body.has_rfc, true);

  const taken = await put(other, taxPath, { ...taxes, rfc: taxes.rfc.toLowerCase(), consent: true });
  refused(taken, 409, "rfc_taken");
  assert.doesNotMatch(JSON.stringify(taken.body), new RegExp(taxes.rfc));
  refused(await call(other, taxPath), 404, "tax_profile_not_found");
  assert.equal((await call(other, creatorPath)).body.has_rfc, false);

  const again = await put(user, taxPath, { ...taxes, curp: undefined, zip_code: "01000", consent: true });
  assert.deepEqual(again.body, { ...taxes, curp: null, zip_code: "01000", consented_at });
});
