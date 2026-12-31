import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { ok, register, sql } from "../local/helpers.mjs";
import { call as send, origin, refused } from "./call.mjs";

const call = (user, path, body) => send(user, path, body === undefined ? {} : { method: "PATCH", body });
const brandsPath = "/api/v1/brands", mine = "/api/v1/me/brands", creatorPath = "/api/v1/me/creator";
const create = (user, body) => send(user, brandsPath, { method: "POST", body });
const valid = { name: "Café Lupita", country: "MX", charge_currency: "MXN" };
const newUsername = () => randomUUID().replaceAll("-", "").slice(0, 20);
const brandsOf = (user) => sql(`select b.referred_by_creator_id as referrer, r.key as role from brand_members m
  join brands b on b.id = m.brand_id join brand_roles r on r.id = m.role_id where m.user_id = '${user.id}'`);

test("health reports the running database", async () => {
  const { status, body } = await call(null, "/health");
  assert.equal(status, 200);
  assert.deepEqual(body, { status: "ok", database: "up" });
});

test("a brand is read by its members and changed by its owner", async (t) => {
  const owner = await register();
  t.after(() => ok(owner.client.auth.signOut()));
  const member = await register();
  t.after(() => ok(member.client.auth.signOut()));
  const other = await register();
  t.after(() => ok(other.client.auth.signOut()));
  const id = randomUUID();
  await sql(`
    insert into brands (id, name, website_url, country, charge_currency, onboarding_step)
      values ('${id}', 'Orbit Notes', 'https://orbit-notes.example', 'MX', 'MXN', 'goal');
    insert into brand_members (brand_id, user_id, role_id)
      select '${id}', case key when 'owner' then '${owner.id}' else '${member.id}' end, id
        from brand_roles where brand_id is null;`);
  const path = "/api/v1/brands/" + id;
  const saved = {
    id, name: "Orbit Notes", website_url: "https://orbit-notes.example", category: null, description: null,
    logo_file_key: null, country: "MX", charge_currency: "MXN", onboarding_step: "goal", status: "onboarding",
    logo_url: null,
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
    refused(await call(owner, "/api/v1/brands/not-an-id"), 404, "brand_not_found");
    refused(await call(owner, path, "{"), 400, "invalid_body");
    refused(await call(owner, path, { name: " " }), 400, "invalid_name");
    refused(await call(owner, path, { website_url: "javascript:alert(1)" }), 400, "invalid_website_url");
    refused(await call(owner, path, { category: 7 }), 400, "invalid_body");
    refused(await call(owner, path, { logo_file_key: 7 }), 400, "invalid_body");
    refused(await call(owner, path, { name: "Taken", logo_file_key: "x" }), 400, "invalid_logo_file_key");
  });

  await t.test("as a member who is not the owner", async () => {
    assert.deepEqual((await call(member, path)).body, saved);
    refused(await call(member, path, { name: "Taken" }), 403, "permission_required");
  });

  await t.test("with another account", async () => {
    refused(await call(other, path), 404, "brand_not_found");
    refused(await call(other, path, { name: "Taken" }), 404, "brand_not_found");
    refused(await call(owner, "/api/v1/brands/" + randomUUID()), 404, "brand_not_found");
  });
  assert.deepEqual((await call(owner, path)).body, saved, "refused calls change nothing");
});

test("the owner erases fields, moves the onboarding and changes country with its currency", async () => {
  const owner = await register();
  const { body: brand } = await create(owner, valid);
  const path = `${brandsPath}/${brand.id}`;
  const filled = {
    ...brand,
    website_url: "https://lupita.example",
    category: "Comida",
    description: "Café de altura.",
    onboarding_step: "target",
    logo_url: null,
  };
  const { website_url, category, description, onboarding_step } = filled;
  const forbidden = {
    status: "active",
    stripe_customer_id: "cus_1",
    referred_by_creator_id: randomUUID(),
    id: randomUUID(),
  };
  assert.deepEqual(
    (
      await call(owner, path, {
        website_url,
        category,
        description,
        onboarding_step,
        ...forbidden,
      })
    ).body,
    filled,
  );
  assert.deepEqual(
    await sql(
      `select status, stripe_customer_id, referred_by_creator_id from brands where id = '${brand.id}'`,
    ),
    [{ status: "onboarding", stripe_customer_id: null, referred_by_creator_id: null }],
  );
  assert.deepEqual((await call(owner, path, { website_url: "", category: "", description: "" })).body, {
    ...filled,
    website_url: null,
    category: null,
    description: null,
  });
  refused(await call(owner, path, { description: "a".repeat(501) }), 400, "invalid_description");

  for (const body of [{ country: "US" }, { charge_currency: "USD" }])
    refused(await call(owner, path, body), 400, "invalid_charge_currency");
  refused(await call(owner, path, { country: "ZZ" }), 400, "invalid_country");
  refused(await call(owner, path, { onboarding_step: "done" }), 400, "invalid_onboarding_step");
  const abroad = (await call(owner, path, { country: "US", charge_currency: "USD" })).body;
  assert.deepEqual([abroad.country, abroad.charge_currency], ["US", "USD"]);
  assert.equal((await call(owner, path, { country: "CA" })).body.country, "CA");
});

test("the onboarding answers are saved one by one, until the onboarding finishes", async () => {
  const [owner, member, other] = await Promise.all([register(), register(), register()]);
  const { body: brand } = await create(owner, valid);
  await sql(`insert into brand_members (brand_id, user_id, role_id)
    select '${brand.id}', '${member.id}', id from brand_roles where brand_id is null and key = 'member'`);
  const brandPath = `${brandsPath}/${brand.id}`;
  const path = `${brandPath}/onboarding`;
  let saved = {
    goal: null,
    experience: null,
    target_age_ranges: null,
    target_description: null,
    campaign_id: null,
  };
  const read = await call(member, path);
  assert.equal(read.status, 200);
  assert.deepEqual(read.body, saved, "nothing is answered yet");
  assert.deepEqual((await call(owner, path, {})).body, saved);

  const steps = [
    { goal: "paid_ads" },
    { experience: "none", goal: null },
    { target_age_ranges: ["18_24", "35_44"], target_description: "Gente que madruga" },
    { goal: "not_sure" },
  ];
  for (const step of steps) {
    const arrived = Object.entries(step).filter(([, value]) => value !== null);
    saved = { ...saved, ...Object.fromEntries(arrived) };
    const changed = await call(owner, path, { ...step, campaign_id: randomUUID() });
    assert.equal(changed.status, 200);
    assert.deepEqual(changed.body, saved);
  }

  refused(await call(null, path), 401, "unauthenticated");
  refused(await call(null, path, { goal: "paid_ads" }), 401, "unauthenticated");
  refused(await call(other, path), 404, "brand_not_found");
  refused(await call(other, path, { goal: "paid_ads" }), 404, "brand_not_found");
  refused(await call(member, path, { goal: "paid_ads" }), 403, "permission_required");
  refused(await call(owner, path, { goal: 7 }), 400, "invalid_body");
  const invalid = { goal: "", experience: "x", target_age_ranges: [], target_description: " " };
  for (const [field, value] of Object.entries(invalid))
    refused(await call(owner, path, { [field]: value }), 400, `invalid_${field}`);
  assert.deepEqual((await call(member, path)).body, saved, "refused calls change nothing");

  // The status does not decide: only an empty step means that it finished.
  const set = (column, value) =>
    sql(`update brands set ${column} = ${value} where id = '${brand.id}'`);
  await set("status", "'suspended'");
  assert.equal((await call(owner, path, { goal: "paid_ads" })).status, 200);
  assert.equal((await call(owner, brandPath, { onboarding_step: "plan" })).status, 200);
  saved.goal = "paid_ads";

  await set("status", "'active'");
  await set("onboarding_step", "null");
  for (const body of [{ goal: "not_sure" }, {}])
    refused(await call(owner, path, body), 409, "onboarding_finished");
  refused(
    await call(owner, brandPath, { name: "Otra", onboarding_step: "goal" }),
    409,
    "onboarding_finished",
  );
  assert.deepEqual((await call(owner, path)).body, saved, "the answers are kept");
  const edited = await call(owner, brandPath, { description: "Café", onboarding_step: null });
  assert.deepEqual(edited.body, {
    ...brand,
    description: "Café",
    onboarding_step: null,
    status: "active",
    logo_url: null,
  });
});

test("a person creates one brand and owns it", async () => {
  const [user, pending] = await Promise.all([register(), register({ terms: false })]);
  refused(await create(null, valid), 401, "unauthenticated");
  refused(await create(pending, valid), 403, "terms_pending");
  const invalid = [
    ["{", "invalid_body"],
    [{ ...valid, name: 7 }, "invalid_body"],
    [{}, "invalid_name"],
    [{ ...valid, country: "MEX" }, "invalid_country"],
    [{ ...valid, charge_currency: "EUR" }, "invalid_charge_currency"],
    [{ ...valid, charge_currency: "USD" }, "invalid_charge_currency"],
    [{ ...valid, country: "US" }, "invalid_charge_currency"],
  ];
  for (const [body, code] of invalid) {
    refused(await create(user, body), 400, code);
  }
  assert.deepEqual(await brandsOf(user), [], "refused calls create nothing");

  const answers = await Promise.all(
    [1, 2, 3].map(() => create(user, { ...valid, status: "active", stripe_customer_id: "cus_1" })),
  );
  assert.deepEqual(answers.map((a) => a.status).sort(), [201, 409, 409]);
  for (const answer of answers.filter((a) => a.status === 409))
    refused(answer, 409, "already_brand_owner");
  const { id, ...rest } = answers.find((a) => a.status === 201).body;
  assert.deepEqual(rest, {
    ...valid,
    website_url: null,
    category: null,
    description: null,
    logo_file_key: null,
    onboarding_step: "goal",
    status: "onboarding",
  });
  assert.deepEqual(await brandsOf(user), [{ referrer: null, role: "owner" }]);
  assert.deepEqual((await call(user, `${brandsPath}/${id}`)).body, { id, ...rest, logo_url: null });
  refused(
    await send(user, creatorPath, {
      method: "POST",
      body: { username: newUsername(), display_name: "Ana" },
    }),
    409,
    "already_brand_member",
  );
});

test("a referral code links the brand to a creator in good standing", async () => {
  const [creator, first, second] = await Promise.all([register(), register(), register()]);
  const { body: profile } = await send(creator, creatorPath, {
    method: "POST",
    body: { username: newUsername(), display_name: "Ana" },
  });
  const withCode = (user, referral_code) => create(user, { ...valid, referral_code });
  refused(await withCode(creator, ""), 409, "already_creator");
  refused(await withCode(second, "NOBODY"), 400, "invalid_referral_code");
  const set = (table, column, status) =>
    sql(`update ${table} set status = '${status}' where ${column} = '${creator.id}'`);
  for (const status of ["suspended", "banned"]) {
    await set("creators", "user_id", status);
    refused(await withCode(second, profile.referral_code), 400, "invalid_referral_code");
  }
  await set("creators", "user_id", "active");
  for (const status of ["suspended", "deleted"]) {
    await set("users", "id", status);
    refused(await withCode(second, profile.referral_code), 400, "invalid_referral_code");
  }
  await set("users", "id", "active");
  assert.deepEqual(await brandsOf(second), [], "a refused code creates nothing");
  assert.equal((await withCode(first, ` ${profile.referral_code.toLowerCase()} `)).status, 201);
  assert.equal((await withCode(second, "")).status, 201);
  assert.deepEqual(await brandsOf(first), [{ referrer: profile.id, role: "owner" }]);
  assert.deepEqual(await brandsOf(second), [{ referrer: null, role: "owner" }]);
});

test("a person lists the brands they belong to, by name", async () => {
  const [user, other] = await Promise.all([register(), register()]);
  refused(await call(null, mine), 401, "unauthenticated");
  assert.deepEqual((await call(user, mine)).body, { brands: [] });
  const { body: theirs } = await create(other, { ...valid, name: "Árbol" });
  await sql(`insert into brand_members (brand_id, user_id, role_id)
    select '${theirs.id}', '${user.id}', id from brand_roles where brand_id is null and key = 'member'`);
  const { body: own } = await create(user, { ...valid, name: "Barro" });
  assert.ok(own.id, "a member of another brand can still create their own");
  assert.deepEqual((await call(user, mine)).body, {
    brands: [
      { ...theirs, role: "member" },
      { ...own, role: "owner" },
    ],
  });
  assert.deepEqual(
    (await call(user, "/api/v1/me")).body.brands.map((b) => [b.name, b.role]),
    [
      ["Árbol", "member"],
      ["Barro", "owner"],
    ],
  );
  assert.deepEqual((await call(other, mine)).body, { brands: [{ ...theirs, role: "owner" }] });
});

test("a brand's tax profile follows its country and is cleared when switching between Mexico and abroad", async (t) => {
  const [owner, member, other] = await Promise.all([register(), register(), register()]);
  t.after(() => Promise.all([owner, member, other].map((u) => ok(u.client.auth.signOut()))));

  const { body: brand } = await create(owner, valid);
  await sql(`insert into brand_members (brand_id, user_id, role_id)
    select '${brand.id}', '${member.id}', id from brand_roles where brand_id is null and key = 'member'`);

  const brandPath = `${brandsPath}/${brand.id}`;
  const taxPath = `${brandPath}/tax-profile`;
  const getTax = (user) => send(user, taxPath);
  const putTax = (user, body) => send(user, taxPath, { method: "PUT", body });

  const mxCompany = {
    rfc: "caf240229ab1",
    legal_name: "Café Lupita S.A. de C.V.",
    tax_regime: "601",
    zip_code: "06700",
    cfdi_use: "g03",
  };
  const mxIndividual = {
    rfc: "veoi950815h1a",
    legal_name: "Lupita Vega",
    tax_regime: "612",
    zip_code: "44100",
    cfdi_use: "d01",
  };
  const foreignTax = {
    rfc: "xexx010101000",
    legal_name: "Orbit Notes Inc.",
    tax_regime: "616",
    zip_code: "SW1A 1AA",
    cfdi_use: "s01",
  };

  // Auth, membership and permission checks.
  refused(await getTax(null), 401, "unauthenticated");
  refused(await putTax(null, mxCompany), 401, "unauthenticated");
  refused(await getTax(other), 404, "brand_not_found");
  refused(await putTax(other, mxCompany), 404, "brand_not_found");
  refused(await getTax(member), 403, "permission_required");
  refused(await putTax(member, mxCompany), 403, "permission_required");
  refused(await getTax(owner), 404, "tax_profile_not_found");

  // Validation rejects bad fields without repeating the submitted value.
  refused(await putTax(owner, "{"), 400, "invalid_body");
  refused(await putTax(owner, { ...mxCompany, rfc: 7 }), 400, "invalid_body");
  const badRfc = await putTax(owner, { ...mxCompany, rfc: "XAXX010101000" });
  refused(badRfc, 400, "invalid_rfc");
  assert.equal(badRfc.body.error.message.includes("XAXX010101000"), false);
  refused(await putTax(owner, { ...mxCompany, tax_regime: "605" }), 400, "invalid_tax_regime");
  refused(await putTax(owner, { ...mxCompany, cfdi_use: "D01" }), 400, "invalid_cfdi_use");
  refused(await putTax(owner, { ...mxCompany, zip_code: "94107-1" }), 400, "invalid_zip_code");

  // Save Mexican company tax data, then replace with Mexican individual tax data.
  const firstSave = await putTax(owner, mxCompany);
  assert.equal(firstSave.status, 200);
  assert.deepEqual(firstSave.body, {
    rfc: "CAF240229AB1",
    legal_name: "Café Lupita S.A. de C.V.",
    tax_regime: "601",
    zip_code: "06700",
    cfdi_use: "G03",
  });
  assert.deepEqual((await getTax(owner)).body, firstSave.body);
  // Tax data never leaks on brand routes.
  assert.equal("rfc" in (await call(owner, brandPath)).body, false);

  const replaced = await putTax(owner, mxIndividual);
  assert.equal(replaced.status, 200);
  assert.deepEqual(replaced.body, {
    rfc: "VEOI950815H1A",
    legal_name: "Lupita Vega",
    tax_regime: "612",
    zip_code: "44100",
    cfdi_use: "D01",
  });

  // Switching MX -> US clears tax data atomically.
  assert.equal((await call(owner, brandPath, { country: "US", charge_currency: "USD" })).status, 200);
  refused(await getTax(owner), 404, "tax_profile_not_found");

  // Foreign brand accepts only XEXX010101000 / 616 / S01 and flexible zip code.
  refused(await putTax(owner, mxCompany), 400, "invalid_rfc");
  refused(await putTax(owner, { ...foreignTax, tax_regime: "601" }), 400, "invalid_tax_regime");
  refused(await putTax(owner, { ...foreignTax, cfdi_use: "G03" }), 400, "invalid_cfdi_use");
  const savedForeign = await putTax(owner, foreignTax);
  assert.equal(savedForeign.status, 200);
  assert.deepEqual(savedForeign.body, {
    rfc: "XEXX010101000",
    legal_name: "Orbit Notes Inc.",
    tax_regime: "616",
    zip_code: "SW1A 1AA",
    cfdi_use: "S01",
  });

  // Switching US -> CA keeps the foreign tax data intact.
  assert.equal((await call(owner, brandPath, { country: "CA" })).status, 200);
  assert.deepEqual((await getTax(owner)).body, savedForeign.body);

  // Switching CA -> MX deletes the foreign tax data.
  assert.equal((await call(owner, brandPath, { country: "MX", charge_currency: "MXN" })).status, 200);
  refused(await getTax(owner), 404, "tax_profile_not_found");

  // Concurrent save + country change never leaves mismatched tax data in the database.
  const [saveRace, moveRace] = await Promise.all([
    putTax(owner, mxCompany),
    call(owner, brandPath, { country: "US", charge_currency: "USD" }),
  ]);
  assert.equal(moveRace.status, 200);
  assert.ok([200, 400, 409].includes(saveRace.status));
  refused(await getTax(owner), 404, "tax_profile_not_found");

  // Clean up test rows so local tests remain tidy.
  t.after(async () => {
    await sql(`delete from brand_tax_profiles where brand_id = '${brand.id}';
      delete from brand_members where brand_id = '${brand.id}';
      delete from brands where id = '${brand.id}';`);
  });
});
