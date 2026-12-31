import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { ok, register, signIn, sql } from "../local/helpers.mjs";
import { call, refused } from "./call.mjs";
import { memberOf } from "./people.mjs";

const deleteAccount = (email) =>
  promisify(execFile)("aws", ["amplifygen3", "local", "backend", "user", "delete", "--email", email, "--yes"]);

const post = (user, path, body) => call(user, path, { method: "POST", body });
const del = (user, path) => call(user, path, { method: "DELETE" });
const newUsername = () => "t" + randomUUID().replaceAll("-", "").slice(0, 19);

async function newBrand(owner, name = "Café Lupita") {
  const created = await post(owner, "/api/v1/brands", { name, country: "MX", charge_currency: "MXN" });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  return created.body;
}

async function subscribe(brandId, planKey, status = "active") {
  await sql(`delete from subscriptions where brand_id = '${brandId}';
    insert into subscriptions (brand_id, plan_version_id, term_months, currency, status, current_term_starts_on, paid_through)
    select '${brandId}', v.id, 1, 'MXN', '${status}', current_date, current_date + 30
      from plan_versions v
      join plans p on p.id = v.plan_id
     where p.key = '${planKey}'
     order by v.valid_from desc, v.created_at desc
     limit 1;`);
}

test("members and roles list active and suspended members, hide deleted accounts and scope custom roles", async (t) => {
  const [owner, member, suspended, deletedRow, deletedAuth, otherOwner, pending] = await Promise.all([
    register(), register(), register(), register(), register(), register(), register({ terms: false }),
  ]);
  t.after(() => Promise.all([owner, member, otherOwner, pending].map((u) => ok(u.client.auth.signOut()))));

  const [brandA, brandB] = await Promise.all([newBrand(owner, "Marca Uno"), newBrand(otherOwner, "Marca Dos")]);
  await Promise.all([member, suspended, deletedRow, deletedAuth].map((u) => call(u, "/api/v1/me")));
  await sql(`
    update users set display_name = 'Ana Dueña' where id = '${owner.id}';
    update users set display_name = 'Beto Miembro' where id = '${member.id}';
    update users set display_name = 'Carlos Suspendido', status = 'suspended' where id = '${suspended.id}';
    update users set display_name = 'Diana Borrada', status = 'deleted' where id = '${deletedRow.id}';
    update users set display_name = 'Elena Sin Cuenta' where id = '${deletedAuth.id}';
    insert into brand_members (brand_id, user_id, role_id)
      select '${brandA.id}', u_id, r.id
        from unnest(array['${member.id}', '${suspended.id}', '${deletedRow.id}', '${deletedAuth.id}']) u_id
        join brand_roles r on r.brand_id is null and r.key = 'member';
    insert into brand_members (brand_id, user_id, role_id)
      select '${brandB.id}', '${member.id}', r.id
        from brand_roles r where r.brand_id is null and r.key = 'member';
    with r_a as (insert into brand_roles (brand_id, key, name) values ('${brandA.id}', 'analyst', 'Analista') returning id)
      insert into brand_role_permissions (role_id, permission_key) select id, 'campaigns.manage' from r_a;
    with r_b as (insert into brand_roles (brand_id, key, name) values ('${brandB.id}', 'secret', 'Secreto') returning id)
      insert into brand_role_permissions (role_id, permission_key) select id, 'brand.manage' from r_b;`);
  await deleteAccount(deletedAuth.email);

  const membersPath = `/api/v1/brands/${brandA.id}/members`;
  const rolesPath = `/api/v1/brands/${brandA.id}/roles`;

  for (const path of [membersPath, rolesPath]) {
    refused(await call(null, path), 401, "unauthenticated");
    refused(await call(pending, path), 403, "terms_pending");
    refused(await call(otherOwner, path), 404, "brand_not_found");
  }
  refused(await call(owner, "/api/v1/brands/not-a-uuid/members"), 404, "brand_not_found");
  refused(await call(owner, "/api/v1/brands/not-a-uuid/roles"), 404, "brand_not_found");

  const expectedMembers = {
    members: [
      { user_id: owner.id, display_name: "Ana Dueña", email: owner.email, role: { key: "owner", name: "Dueño" } },
      { user_id: member.id, display_name: "Beto Miembro", email: member.email, role: { key: "member", name: "Miembro" } },
      { user_id: suspended.id, display_name: "Carlos Suspendido", email: suspended.email, role: { key: "member", name: "Miembro" } },
    ],
  };
  assert.deepEqual((await call(owner, membersPath)).body, expectedMembers);
  assert.deepEqual((await call(member, membersPath)).body, expectedMembers);

  const expectedRoles = {
    roles: [
      { key: "analyst", name: "Analista", permissions: ["campaigns.manage"] },
      {
        key: "owner",
        name: "Dueño",
        permissions: [
          "brand.manage", "campaigns.manage", "contracts.sign",
          "members.manage", "subscription.manage", "tax_profile.manage",
        ],
      },
      { key: "member", name: "Miembro", permissions: ["campaigns.manage", "contracts.sign"] },
    ],
  };
  assert.deepEqual((await call(owner, rolesPath)).body, expectedRoles);
  // member belongs to both brandA and brandB, so brandB's custom role must not leak here.
  assert.deepEqual((await call(member, rolesPath)).body, expectedRoles);
});

test("inviting requires members.manage, blocks privilege escalation, hides account state and frees slots on cancel, decline or expiry", async (t) => {
  const [owner, regularMember, creatorUser, otherOwner, invitee, outsider] = await Promise.all([
    register(), register(), register(), register(), register(), register(),
  ]);
  t.after(() => Promise.all([owner, regularMember, creatorUser, otherOwner, invitee, outsider].map((u) => ok(u.client.auth.signOut()))));

  const brand = await newBrand(owner, "Café Sol");
  await newBrand(otherOwner, "Otra Marca");
  assert.equal((await post(creatorUser, "/api/v1/me/creator", { username: newUsername(), display_name: "Creadora" })).status, 201);
  await subscribe(brand.id, "scale");

  await call(regularMember, "/api/v1/me");
  await sql(`insert into brand_members (brand_id, user_id, role_id)
    select '${brand.id}', '${regularMember.id}', id from brand_roles where brand_id is null and key = 'member'`);

  // Custom roles: manager has members.manage + campaigns.manage (no contracts.sign); viewer has only campaigns.manage.
  const manager = await memberOf(brand.id, "members.manage,campaigns.manage");
  t.after(() => ok(manager.client.auth.signOut()));
  await sql(`with r as (insert into brand_roles (brand_id, key, name) values ('${brand.id}', 'viewer', 'Vista') returning id)
    insert into brand_role_permissions (role_id, permission_key) select id, 'campaigns.manage' from r`);

  const invPath = `/api/v1/brands/${brand.id}/member-invitations`;

  // Access control: regular member cannot list, create or cancel invitations.
  refused(await call(null, invPath), 401, "unauthenticated");
  refused(await call(outsider, invPath), 404, "brand_not_found");
  refused(await call(regularMember, invPath), 403, "permission_required");
  refused(await post(regularMember, invPath, { email: "new@example.com", role_key: "member" }), 403, "permission_required");
  refused(await del(regularMember, `${invPath}/${randomUUID()}`), 403, "permission_required");

  // Input validation.
  refused(await post(owner, invPath, "{"), 400, "invalid_body");
  refused(await post(owner, invPath, { email: 7, role_key: "member" }), 400, "invalid_body");
  refused(await post(owner, invPath, { email: "bad", role_key: "member" }), 400, "invalid_email");
  refused(await post(owner, invPath, { email: "ok@example.com", role_key: "" }), 400, "invalid_role_key");
  refused(await post(owner, invPath, { email: "ok@example.com", role_key: "unknown" }), 400, "invalid_role_key");

  // Privilege escalation: manager cannot grant permissions it does not have.
  refused(await post(manager, invPath, { email: "a@example.com", role_key: "owner" }), 403, "role_not_allowed");
  refused(await post(manager, invPath, { email: "a@example.com", role_key: "member" }), 403, "role_not_allowed");
  const managerInv = await post(manager, invPath, { email: "viewer@example.com", role_key: "viewer" });
  assert.equal(managerInv.status, 201);
  assert.deepEqual(managerInv.body.role, { key: "viewer", name: "Vista" });
  assert.equal((await del(manager, `${invPath}/${managerInv.body.id}`)).status, 204);

  // Already a member.
  refused(await post(owner, invPath, { email: regularMember.email.toUpperCase(), role_key: "member" }), 409, "already_member");

  // Same 201 response shape whether email has no account, is a creator, or owns another brand.
  const ghostEmail = `ghost-${randomUUID().slice(0, 8)}@example.com`;
  const [ghostRes, creatorRes, otherOwnerRes] = await Promise.all([
    post(owner, invPath, { email: ` ${ghostEmail.toUpperCase()} `, role_key: "member" }),
    post(owner, invPath, { email: creatorUser.email.toUpperCase(), role_key: "member" }),
    post(owner, invPath, { email: otherOwner.email.toUpperCase(), role_key: "owner" }),
  ]);
  for (const res of [ghostRes, creatorRes, otherOwnerRes]) {
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.deepEqual(Object.keys(res.body).sort(), ["created_at", "email", "expires_at", "id", "invited_by", "role"]);
    const lifetimeMs = new Date(res.body.expires_at).getTime() - new Date(res.body.created_at).getTime();
    assert.equal(lifetimeMs, 7 * 86400 * 1000, "invitations expire after 7 days");
  }
  assert.equal(ghostRes.body.email, ghostEmail);
  assert.equal(creatorRes.body.email, creatorUser.email.toLowerCase());

  // Duplicate pending (case-insensitive) is refused.
  refused(await post(owner, invPath, { email: ghostEmail.toUpperCase(), role_key: "member" }), 409, "invitation_exists");

  // Cancel frees slot and allows re-inviting.
  refused(await del(owner, `${invPath}/not-a-uuid`), 404, "invitation_not_found");
  refused(await del(owner, `${invPath}/${randomUUID()}`), 404, "invitation_not_found");
  assert.equal((await del(owner, `${invPath}/${ghostRes.body.id}`)).status, 204);
  refused(await del(owner, `${invPath}/${ghostRes.body.id}`), 409, "invitation_not_pending");
  const reinvited = await post(owner, invPath, { email: ghostEmail, role_key: "member" });
  assert.equal(reinvited.status, 201);

  // Expiry hides from lists, refuses actions with invitation_expired, and allows re-inviting.
  const expRes = await post(owner, invPath, { email: invitee.email, role_key: "member" });
  assert.equal(expRes.status, 201);
  await sql(`update brand_member_invitations set created_at = now() - interval '8 days',
    expires_at = now() - interval '1 day' where id = '${expRes.body.id}'`);
  assert.equal((await call(owner, invPath)).body.invitations.some((i) => i.id === expRes.body.id), false);
  assert.equal((await call(invitee, "/api/v1/me/member-invitations")).body.invitations.some((i) => i.id === expRes.body.id), false);
  // Outsider still gets 404 even on expired invitation.
  refused(await post(outsider, `/api/v1/me/member-invitations/${expRes.body.id}/accept`), 404, "invitation_not_found");
  refused(await post(invitee, `/api/v1/me/member-invitations/${expRes.body.id}/accept`), 409, "invitation_expired");
  refused(await del(owner, `${invPath}/${expRes.body.id}`), 409, "invitation_expired");

  // Re-invite after expiry, then decline frees slot and allows re-inviting again.
  const secondInv = await post(owner, invPath, { email: invitee.email, role_key: "member" });
  assert.equal(secondInv.status, 201);
  refused(await post(outsider, `/api/v1/me/member-invitations/${secondInv.body.id}/decline`), 404, "invitation_not_found");
  assert.equal((await post(invitee, `/api/v1/me/member-invitations/${secondInv.body.id}/decline`)).status, 204);
  refused(await post(invitee, `/api/v1/me/member-invitations/${secondInv.body.id}/accept`), 409, "invitation_not_pending");
  refused(await post(invitee, `/api/v1/me/member-invitations/${secondInv.body.id}/decline`), 409, "invitation_not_pending");
  assert.equal((await post(owner, invPath, { email: invitee.email, role_key: "member" })).status, 201);
});

test("invited user matches live auth email, sees minimal brand data and follows account/owner rules on accept", async (t) => {
  const [ownerA, ownerB, creatorUser, invitee, other] = await Promise.all([
    register(), register(), register(), register(), register(),
  ]);
  t.after(() => Promise.all([ownerA, ownerB, creatorUser, invitee, other].map((u) => ok(u.client.auth.signOut()))));

  const [brandA, brandB] = await Promise.all([newBrand(ownerA, "Marca Alfa"), newBrand(ownerB, "Marca Beta")]);
  await Promise.all([subscribe(brandA.id, "scale"), subscribe(brandB.id, "scale")]);
  assert.equal((await post(creatorUser, "/api/v1/me/creator", { username: newUsername(), display_name: "Ana" })).status, 201);

  const invite = async (actor, brandId, email, role_key) => {
    const res = await post(actor, `/api/v1/brands/${brandId}/member-invitations`, { email, role_key });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    return res.body;
  };

  await sql(`update users set display_name = 'Sofía Dueña' where id = '${ownerA.id}'`);
  await call(invitee, "/api/v1/me");
  // Simulate stale users.email copy while auth."user".email stays invitee.email.
  const staleEmail = `stale-${randomUUID().slice(0, 8)}@example.com`;
  await sql(`update users set email = '${staleEmail}' where id = '${invitee.id}'`);

  const invLive = await invite(ownerA, brandA.id, invitee.email.toUpperCase(), "member");
  const invStale = await invite(ownerA, brandA.id, staleEmail, "member");

  // Unauthenticated and invalid UUID checks.
  refused(await call(null, "/api/v1/me/member-invitations"), 401, "unauthenticated");
  refused(await post(invitee, "/api/v1/me/member-invitations/not-a-uuid/accept"), 404, "invitation_not_found");
  refused(await post(invitee, "/api/v1/me/member-invitations/not-a-uuid/decline"), 404, "invitation_not_found");

  // Live auth email sees ONLY invLive, and ONLY minimal fields (no brand_id or other brand data).
  const myList = await call(invitee, "/api/v1/me/member-invitations");
  assert.equal(myList.status, 200);
  assert.equal(myList.body.invitations.length, 1);
  const shown = myList.body.invitations[0];
  assert.deepEqual(Object.keys(shown).sort(), ["brand_name", "created_at", "expires_at", "id", "invited_by_name", "role"]);
  assert.equal(shown.id, invLive.id);
  assert.equal(shown.brand_name, "Marca Alfa");
  assert.deepEqual(shown.role, { key: "member", name: "Miembro" });
  assert.equal(shown.invited_by_name, "Sofía Dueña");
  assert.equal("brand_id" in shown, false);

  // Stale users.email invitation looks non-existent to invitee, and invLive looks non-existent to other.
  refused(await post(invitee, `/api/v1/me/member-invitations/${invStale.id}/accept`), 404, "invitation_not_found");
  refused(await post(other, `/api/v1/me/member-invitations/${invLive.id}/accept`), 404, "invitation_not_found");

  // Accept joins Brand A as member.
  const acceptedA = await post(invitee, `/api/v1/me/member-invitations/${invLive.id}/accept`);
  assert.equal(acceptedA.status, 201, JSON.stringify(acceptedA.body));
  assert.equal(acceptedA.body.brand_id, brandA.id);
  assert.equal(acceptedA.body.brand_name, "Marca Alfa");
  assert.equal(acceptedA.body.user_id, invitee.id);
  assert.equal(acceptedA.body.email, invitee.email);
  assert.deepEqual(acceptedA.body.role, { key: "member", name: "Miembro" });
  refused(await post(invitee, `/api/v1/me/member-invitations/${invLive.id}/accept`), 409, "invitation_not_pending");

  // Same user can also join Brand B as member (multiple brands allowed as member).
  const invB = await invite(ownerB, brandB.id, invitee.email, "member");
  assert.equal((await post(invitee, `/api/v1/me/member-invitations/${invB.id}/accept`)).status, 201);
  assert.equal((await call(invitee, "/api/v1/me/brands")).body.brands.length, 2);

  // Creator cannot accept.
  const creatorInv = await invite(ownerA, brandA.id, creatorUser.email, "member");
  refused(await post(creatorUser, `/api/v1/me/member-invitations/${creatorInv.id}/accept`), 409, "already_creator");

  // Owner of Brand A cannot accept an owner invitation to Brand B, but can accept a member invitation to Brand B.
  const ownerInvB = await invite(ownerB, brandB.id, ownerA.email, "owner");
  refused(await post(ownerA, `/api/v1/me/member-invitations/${ownerInvB.id}/accept`), 409, "already_brand_owner");
  assert.equal((await del(ownerB, `/api/v1/brands/${brandB.id}/member-invitations/${ownerInvB.id}`)).status, 204);

  const memberInvB = await invite(ownerB, brandB.id, ownerA.email, "member");
  assert.equal((await post(ownerA, `/api/v1/me/member-invitations/${memberInvB.id}/accept`)).status, 201);
});

test("member limits default to 1 without open subscription, do not double-count on accept, and handle concurrency", async (t) => {
  const [owner, invitee1, invitee2, raceCreator, raceOwner] = await Promise.all([
    register(), register(), register(), register(), register(),
  ]);
  t.after(() => Promise.all([owner, raceCreator, raceOwner].map((u) => ok(u.client.auth.signOut()))));

  const brand = await newBrand(owner, "Café Límite");
  const invPath = `/api/v1/brands/${brand.id}/member-invitations`;

  // Without subscription: limit is 1 (only the owner).
  refused(await post(owner, invPath, { email: invitee1.email, role_key: "member" }), 409, "member_limit_reached");

  // Ended subscription (even scale) counts as no subscription: limit is 1.
  await subscribe(brand.id, "scale", "ended");
  refused(await post(owner, invPath, { email: invitee1.email, role_key: "member" }), 409, "member_limit_reached");

  // Basic plan has max_members = 1.
  await subscribe(brand.id, "basic", "active");
  refused(await post(owner, invPath, { email: invitee1.email, role_key: "member" }), 409, "member_limit_reached");

  // Growth plan has max_members = 3 (1 owner + 2 invites = 3).
  await subscribe(brand.id, "growth", "active");
  const inv1 = await post(owner, invPath, { email: invitee1.email, role_key: "member" });
  const inv2 = await post(owner, invPath, { email: invitee2.email, role_key: "member" });
  assert.equal(inv1.status, 201);
  assert.equal(inv2.status, 201);
  refused(await post(owner, invPath, { email: "fourth@example.com", role_key: "member" }), 409, "member_limit_reached");

  // Accepting inv1 does NOT double-count itself when at limit (1 owner + 2 pending = 3).
  assert.equal((await post(invitee1, `/api/v1/me/member-invitations/${inv1.body.id}/accept`)).status, 201);

  // If subscription ends before invitee2 accepts, accept is refused with member_limit_reached.
  await subscribe(brand.id, "growth", "ended");
  refused(await post(invitee2, `/api/v1/me/member-invitations/${inv2.body.id}/accept`), 409, "member_limit_reached");

  // Deleting invitee1's account frees their slot; suspended users still hold theirs.
  await subscribe(brand.id, "growth", "active");
  assert.equal((await post(invitee2, `/api/v1/me/member-invitations/${inv2.body.id}/accept`)).status, 201);
  // Now 3 active members (owner, invitee1, invitee2) -> full.
  refused(await post(owner, invPath, { email: "extra@example.com", role_key: "member" }), 409, "member_limit_reached");
  // Suspend invitee2: still occupies a slot!
  await sql(`update users set status = 'suspended' where id = '${invitee2.id}'`);
  refused(await post(owner, invPath, { email: "extra@example.com", role_key: "member" }), 409, "member_limit_reached");
  // Delete invitee1's account: frees 1 slot -> concurrent invites can take at most 1!
  await deleteAccount(invitee1.email);
  const concurrentInvites = await Promise.all([
    post(owner, invPath, { email: `race1-${randomUUID().slice(0, 8)}@example.com`, role_key: "member" }),
    post(owner, invPath, { email: `race2-${randomUUID().slice(0, 8)}@example.com`, role_key: "member" }),
    post(owner, invPath, { email: `race3-${randomUUID().slice(0, 8)}@example.com`, role_key: "member" }),
  ]);
  assert.deepEqual(concurrentInvites.map((r) => r.status).sort(), [201, 409, 409]);
  for (const failed of concurrentInvites.filter((r) => r.status === 409)) {
    refused(failed, 409, "member_limit_reached");
  }

  // Re-signed-up user with deleted account's email can be invited again!
  await subscribe(brand.id, "scale", "active");
  const reborn = await signIn(invitee1.email);
  t.after(() => ok(reborn.client.auth.signOut()));
  const { body: terms } = await call(null, "/api/v1/terms");
  assert.equal(
    (await post(reborn, "/api/v1/me/terms-acceptances", { template_version_id: terms.template_version_id })).status,
    201,
  );
  const reinviteDeleted = await post(owner, invPath, { email: invitee1.email, role_key: "member" });
  assert.equal(reinviteDeleted.status, 201);
  assert.equal((await post(reborn, `/api/v1/me/member-invitations/${reinviteDeleted.body.id}/accept`)).status, 201);

  // Concurrency: accept invitation vs POST /api/v1/me/creator never creates both.
  const creatorRaceInv = (await post(owner, invPath, { email: raceCreator.email, role_key: "member" })).body;
  const [acceptRes, creatorRes] = await Promise.all([
    post(raceCreator, `/api/v1/me/member-invitations/${creatorRaceInv.id}/accept`),
    post(raceCreator, "/api/v1/me/creator", { username: newUsername(), display_name: "Ana Race" }),
  ]);
  assert.deepEqual([acceptRes.status, creatorRes.status].sort(), [201, 409]);
  if (acceptRes.status === 409) refused(acceptRes, 409, "already_creator");
  else refused(creatorRes, 409, "already_brand_member");
  const [creatorCount] = await sql(`select
    (select count(*)::int from creators where user_id = '${raceCreator.id}') as creators,
    (select count(*)::int from brand_members where user_id = '${raceCreator.id}') as memberships`);
  assert.equal(Number(creatorCount.creators) + Number(creatorCount.memberships), 1);

  // Concurrency: accept owner invitation vs POST /api/v1/brands never leaves two owned brands.
  const ownerRaceInv = (await post(owner, invPath, { email: raceOwner.email, role_key: "owner" })).body;
  const [acceptOwnerRes, createBrandRes] = await Promise.all([
    post(raceOwner, `/api/v1/me/member-invitations/${ownerRaceInv.id}/accept`),
    post(raceOwner, "/api/v1/brands", { name: "Marca Race", country: "MX", charge_currency: "MXN" }),
  ]);
  assert.deepEqual([acceptOwnerRes.status, createBrandRes.status].sort(), [201, 409]);
  const loser = acceptOwnerRes.status === 409 ? acceptOwnerRes : createBrandRes;
  refused(loser, 409, "already_brand_owner");
  const [ownedCount] = await sql(`select count(*)::int as owned from brand_members m
    join brand_roles r on r.id = m.role_id
    where m.user_id = '${raceOwner.id}' and r.brand_id is null and r.key = 'owner'`);
  assert.equal(Number(ownedCount.owned), 1);
});

test("two answers at once to one invitation leave a single answer", async (t) => {
  const [owner, twice, both] = await Promise.all([register(), register(), register()]);
  t.after(() => Promise.all([owner, twice, both].map((u) => ok(u.client.auth.signOut()))));
  const brand = await newBrand(owner, "Marca Doble");
  await subscribe(brand.id, "scale");
  const invite = async ({ email }) => {
    const { status, body } = await post(owner, `/api/v1/brands/${brand.id}/member-invitations`, { email, role_key: "member" });
    assert.equal(status, 201, JSON.stringify(body));
    return `/api/v1/me/member-invitations/${body.id}`;
  };
  const [twicePath, bothPath] = [await invite(twice), await invite(both)];

  const accepted = await Promise.all([post(twice, `${twicePath}/accept`), post(twice, `${twicePath}/accept`)]);
  assert.deepEqual(accepted.map((r) => r.status).sort(), [201, 409]);
  refused(accepted.find((r) => r.status === 409), 409, "invitation_not_pending");

  // Hold the Brand until both wait for it, the order in which they could deadlock. Straight to
  // the database, because the backend retries a deadlock and hides it.
  await call(both, "/api/v1/me");
  const answer = async (name) => (await sql(`select outcome from ${name}_brand_member_invitation('${both.id}', '${bothPath.split("/").at(-1)}')`))[0].outcome;
  const held = sql(`select id from brands where id = '${brand.id}' for update; select pg_sleep(1.5)`);
  await delay(400);
  const declining = answer("decline");
  await delay(400);
  assert.deepEqual(await Promise.all([declining, answer("accept"), held.then(() => "released")]),
    ["saved", "invitation_not_pending", "released"]);
});
