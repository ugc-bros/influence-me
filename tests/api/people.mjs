import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ok, register, sql } from "../local/helpers.mjs";
import { call } from "./call.mjs";

export const post = (user, path, body) => call(user, path, { method: "POST", body });
export const invite = (user, campaignId, creator_id) => post(user, `/api/v1/campaigns/${campaignId}/invitations`, { creator_id });

/** A creator that a brand can choose: verified, with a complete profile and a niche. */
export async function creator() {
  const user = await register();
  await ok(user.client.from("profiles").insert({ role: "creator", display_name: "Ana" }));
  const username = "t" + randomUUID().replaceAll("-", "").slice(0, 19);
  const { body } = await post(user, "/api/v1/me/creator", {
    username, display_name: "Ana", state: "JAL", languages: ["es"], tagline: "Recetas", bio: "Cocino en casa.",
  });
  await sql(`insert into creator_niches (creator_id, niche_id) select '${body.id}', id from niches where key = 'food';
    update creators set status = 'active' where id = '${body.id}'`);
  return { ...user, username, creatorId: body.id };
}

/** An active brand without a subscription, so the limits of the Basic plan apply: 10 invitations a day. */
export async function brand() {
  const user = await register();
  const { body: { id } } = await post(user, "/api/v1/brands", { name: "Café Lupita", country: "MX", charge_currency: "MXN" });
  await sql(`update brands set status = 'active' where id = '${id}'`);
  const draft = async (changes = {}) => {
    const { status, body } = await post(user, `/api/v1/brands/${id}/campaigns`, {
      kind: "classic", title: "Café de olla", brief: "Muestra la taza", min_level: "bronze", slots: 2, visibility: "invite_only", ...changes,
    });
    assert.equal(status, 201, JSON.stringify(body));
    return body.id;
  };
  const campaign = async (changes) => {
    const campaignId = await draft(changes);
    assert.equal((await post(user, `/api/v1/campaigns/${campaignId}/publish`)).status, 200);
    return campaignId;
  };
  /** An invitation that waits for the creator. */
  const invited = async (campaignId, who) => {
    const { status, body } = await invite(user, campaignId, who.creatorId);
    assert.equal(status, 201, JSON.stringify(body));
    return body.id;
  };
  return { user, id, draft, campaign, invited };
}

/** A new member of the brand whose role grants only these permissions, separated by commas. */
export async function memberOf(brandId, permissions) {
  const user = await register();
  await sql(`with role as (insert into brand_roles (brand_id, key, name) values ('${brandId}', 'r${randomUUID()}', 'Rol') returning id),
    granted as (insert into brand_role_permissions (role_id, permission_key) select id, p from role, unnest('{${permissions}}'::text[]) p)
    insert into brand_members (brand_id, user_id, role_id) select '${brandId}', '${user.id}', id from role`);
  return user;
}
