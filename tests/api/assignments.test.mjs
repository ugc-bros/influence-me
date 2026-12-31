import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { makeCampaign, saveCampaign } from "../../src/lib/campaigns.ts";
import { brief, input } from "../fixtures/campaign.mjs";
import { ok, register, sql } from "../local/helpers.mjs";
import { call, refused } from "./call.mjs";

const post = (user, path, body) => call(user, path, { method: "POST", body });

async function creatorNamed(display_name) {
  const user = await register();
  await ok(user.client.from("profiles").insert({ role: "creator", display_name }));
  const username = "t" + randomUUID().replaceAll("-", "").slice(0, 19);
  const { body } = await post(user, "/api/v1/me/creator", {
    username, display_name, state: "JAL", languages: ["es"], tagline: "Recetas", bio: "Cocino en casa.",
  });
  await sql(`insert into creator_niches (creator_id, niche_id) select '${body.id}', id from niches where key = 'food';
    update creators set status = 'active' where id = '${body.id}'`);
  return { ...user, username, creatorId: body.id };
}

async function brandWithCampaign() {
  const user = await register();
  await ok(user.client.from("profiles").insert({ role: "brand", display_name: "Marca" }));
  const { body } = await post(user, "/api/v1/brands", { name: "Marca", country: "MX", charge_currency: "MXN" });
  const campaign = makeCampaign(brief, input);
  await saveCampaign({ kind: "amplify", client: user.client, ownerId: user.id }, campaign);
  return { ...user, path: `/api/v1/brands/${body.id}`, campaign };
}

test("a brand finds a creator and shares a brief with them once", async (t) => {
  const [brand, other, creator] = await Promise.all([brandWithCampaign(), brandWithCampaign(), creatorNamed("Sofía Ñandú")]);
  const people = [brand, other, creator];
  t.after(() => Promise.all(people.map((p) => ok(p.client.auth.signOut()))));
  const find = async (who, search, campaign = brand.campaign.id) => (await call(who,
    `${who.path}/creators?${new URLSearchParams({ search, campaign_id: campaign })}`)).body.creators;
  const share = (who, campaign_id, creator_id) => post(who, `${who.path}/assignments`, { campaign_id, creator_id });
  const { id: campaignId } = brand.campaign;

  await t.test("by username, or by name without accents", async () => {
    const [found, ...rest] = await find(brand, "@" + creator.username.toUpperCase());
    assert.deepEqual(rest, []);
    // Every key: nothing private, and never the creator's code.
    assert.deepEqual(found, {
      id: creator.creatorId, username: creator.username, display_name: "Sofía Ñandú", level: "bronze",
      niches: found.niches, assigned: false,
    });
    assert.deepEqual(found.niches.map(({ key }) => key), ["food"]);
    assert.ok((await find(brand, "sofia nandu")).length);
    assert.deepEqual(await find(brand, "%"), []);
  });

  await t.test("with invalid input or someone else's campaign", async () => {
    refused(await call(brand, `${brand.path}/creators?search=${"a".repeat(81)}`), 400, "invalid_search");
    refused(await call(brand, `${brand.path}/creators?campaign_id=x`), 400, "invalid_campaign_id");
    refused(await share(brand, "x", creator.creatorId), 400, "invalid_campaign_id");
    refused(await share(brand, campaignId, "x"), 400, "invalid_creator_id");
    refused(await share(brand, campaignId, randomUUID()), 404, "creator_not_found");
    refused(await share(other, campaignId, creator.creatorId), 404, "campaign_not_found");
  });

  await t.test("only as a member of the brand", async () => {
    refused(await call(null, `${brand.path}/creators`), 401, "unauthenticated");
    for (const who of [other, creator]) {
      refused(await call(who, `${brand.path}/creators`), 404, "brand_not_found");
      refused(await post(who, `${brand.path}/assignments`, { campaign_id: campaignId, creator_id: creator.creatorId }),
        404, "brand_not_found");
    }
  });

  await t.test("two requests at once share it once", async () => {
    const both = await Promise.all([1, 2].map(() => share(brand, campaignId, creator.creatorId)));
    assert.deepEqual(both.map(({ status }) => status).sort(), [201, 409]);
    refused(both.find(({ status }) => status === 409), 409, "already_assigned");
    assert.equal((await find(brand, creator.username))[0].assigned, true);
    assert.equal((await find(other, creator.username))[0].assigned, false, "another brand does not learn of it");
    const jobs = await ok(creator.client.from("campaign_assignments").select("creator_label,brief_json"));
    assert.deepEqual(jobs, [{ creator_label: "Sofía Ñandú", brief_json: brand.campaign.brief_json }]);
  });

  await t.test("not from a workspace of a creator", async () => {
    await sql(`update profiles set role = 'creator' where id = '${other.id}'`);
    refused(await share(other, other.campaign.id, creator.creatorId), 403, "permission_required");
    await sql(`update profiles set role = 'brand' where id = '${other.id}'`);
  });

  await t.test("not when the profile is incomplete or the creator cannot work", async () => {
    const id = creator.creatorId;
    for (const [change, back] of [
      ["update creators set bio = null", "update creators set bio = 'Cocino en casa.'"],
      ...["onboarding", "in_review", "suspended"].map((status) =>
        [`update creators set status = '${status}'`, "update creators set status = 'active'"]),
    ]) {
      await sql(`${change} where id = '${id}'`);
      assert.deepEqual(await find(brand, creator.username), []);
      refused(await share(other, other.campaign.id, id), 404, "creator_not_found");
      await sql(`${back} where id = '${id}'`);
    }
    await sql(`delete from creator_niches where creator_id = '${id}'`);
    assert.deepEqual(await find(brand, creator.username), []);
  });
});
