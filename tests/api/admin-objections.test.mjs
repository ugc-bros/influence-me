import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { marketSql } from "../fixtures/market.mjs";
import { register, sql } from "../local/helpers.mjs";
import { call, refused } from "./call.mjs";

/** The rows of a query with their types: sql() gives every value as text. */
const rows = async (query) => JSON.parse((await sql(`select coalesce(jsonb_agg(q), '[]') as found from (${query}) q`))[0].found);
const iso = (value) => value && new Date(value).toISOString();

/** A brand, a creator and an Admin with the support role, with an open Objection to a scheduled Period. */
async function market() {
  const [owner, member, ana, admin] = await Promise.all([0, 1, 2, 3].map(() => register()));
  const tag = randomUUID().replaceAll("-", "");
  await sql(marketSql({ tag, owner: owner.id, member: member.id, creator: ana.id, admin: admin.id }));
  const [ids] = await sql(`select c.id as contract, c.brand_id as brand, c.campaign_id as campaign,
      cr.id as creator, p.id as period, d.id as deliverable, o.id as objection,
      v.id as version, pub.id as publication
    from contracts c
    join creators cr on cr.id = c.creator_id
    join periods p on p.contract_id = c.id
    join deliverables d on d.period_id = p.id
    join objections o on o.period_id = p.id
    join deliverable_versions v on v.deliverable_id = d.id
    join publications pub on pub.deliverable_id = d.id
    where cr.user_id = '${ana.id}'`);
  return { tag, owner, member, ana, admin, ...ids };
}

async function makeAdmin(roleKey) {
  const user = await register();
  await sql(`insert into staff_members (user_id, created_by) values ('${user.id}', '${user.id}');
    ${roleKey ? `insert into staff_member_roles (staff_user_id, role_id, granted_by)
      select '${user.id}', id, '${user.id}' from staff_roles where key = '${roleKey}';` : ""}`);
  assert.equal((await call(user, "/api/v1/me")).body.is_admin, true);
  return user;
}

/** Puts the fixture's Period in objected with a validated pay and a fixed deadline. */
async function object(m, { kind = "video", validatedPay = 60000, deadline = "2027-02-01T15:30:00Z" } = {}) {
  await sql(`update periods set status = 'objected', period_kind = '${kind}',
      agreed_pay_cents = ${kind === "bonus" ? 0 : 60000}, validated_pay_cents = ${validatedPay},
      validated_at = '2027-01-08T12:00:00Z', objection_deadline = '${deadline}', creator_had_rfc = true
    where id = '${m.period}';
    update deliverables set validation = 'valid', validated_by = null, invalid_reason = null
    where id = '${m.deliverable}'`);
}

/** Adds another valid Deliverable of the same Period and object to the Objection. */
async function addDeliverable(m, sequence) {
  const [{ id }] = await sql(`insert into deliverables (contract_id, period_id, sequence, due_at, validation)
    values ('${m.contract}', '${m.period}', ${sequence}, '2027-01-09T12:00:00Z', 'valid') returning id`);
  await sql(`insert into objection_deliverables (objection_id, deliverable_id)
    values ('${m.objection}', '${id}')`);
  return id;
}

const resolve = (admin, objectionId, body, headers) =>
  call(admin, `/api/v1/admin/objections/${objectionId}/resolve`, { method: "POST", body, headers });
const decide = (deliverable_id, upheld) => ({ deliverable_id, upheld });
const resolution = (deliverables, note = "Revisado") => ({ deliverables, resolution_note: note });

/** Moves an Admin session's clock so it is active but not recently identified. */
const ageAdminSession = (user) => sql(`update admin_sessions
  set started_at = now() - interval '10 minutes', last_used_at = now() - interval '1 second'
  where staff_user_id = '${user.id}'`);

test("only Admins with objection.resolve and a recent sign-in resolve Objections", async () => {
  const [support, super_, expired, outsider] = await Promise.all([
    market(), market(), market(), register(),
  ]);
  await Promise.all([object(support), object(super_), object(expired)]);

  const before = resolution([decide(support.deliverable, false)], "Sin cambios");
  refused(await call(null, `/api/v1/admin/objections/${support.objection}/resolve`, {
    method: "POST", body: before,
  }), 401, "unauthenticated");
  refused(await resolve(outsider, support.objection, before), 403, "not_admin");

  const noRole = await makeAdmin();
  refused(await resolve(noRole, support.objection, before), 403, "permission_required");
  // The permission is checked before the recent identification.
  await ageAdminSession(noRole);
  refused(await resolve(noRole, support.objection, before), 403, "permission_required");

  await call(expired.admin, "/api/v1/me");
  await ageAdminSession(expired.admin);
  refused(await resolve(expired.admin, expired.objection,
    resolution([decide(expired.deliverable, false)], "Sin cambios")), 403, "identification_required");

  const bySupport = await resolve(support.admin, support.objection,
    resolution([decide(support.deliverable, false)], "Sin cambios"));
  assert.equal(bySupport.status, 200, JSON.stringify(bySupport.body));
  assert.equal(bySupport.body.status, "rejected");

  const superadmin = await makeAdmin("superadmin");
  const bySuperadmin = await resolve(superadmin, super_.objection,
    resolution([decide(super_.deliverable, false)], "Sin cambios"));
  assert.equal(bySuperadmin.status, 200, JSON.stringify(bySuperadmin.body));
  assert.equal(bySuperadmin.body.status, "rejected");
});

test("an Admin lists the Objections oldest first, filtered, without Admin ids or video keys", async () => {
  const [first, second, third, noRole, outsider] = await Promise.all([
    market(), market(), market(), makeAdmin(), register(),
  ]);
  const older = "2027-01-01T10:00:00Z";
  const tied = "2027-01-02T10:00:00Z";
  await sql(`update objections set created_at = '${older}', status = 'rejected',
      resolved_at = now(), resolution_note = 'No' where id = '${first.objection}';
    update objections set created_at = '${tied}', status = 'upheld',
      resolved_at = now(), resolution_note = 'Sí' where id = '${second.objection}';
    update objections set created_at = '${tied}' where id = '${third.objection}'`);

  // The oldest Objection has two Deliverables, out of sequence, with versions in rounds.
  await sql(`update deliverables set sequence = 2 where id = '${first.deliverable}'`);
  const seq1 = await addDeliverable(first, 1);
  await sql(`update deliverable_versions set submitted_at = '2027-01-05T08:00:00Z'
      where deliverable_id = '${first.deliverable}';
    insert into deliverable_versions (deliverable_id, round, video_asset_id, submitted_at)
      values ('${first.deliverable}', 1, 'video', '2027-01-06T08:00:00Z'),
        ('${seq1}', 0, 'video', '2027-01-03T08:00:00Z');
    update objection_deliverables set upheld = false where objection_id = '${first.objection}'`);

  const list = async (status) => {
    const { status: http, body } = await call(second.admin, `/api/v1/admin/objections${status ? `?status=${status}` : ""}`);
    assert.equal(http, 200, JSON.stringify(body));
    const mine = new Set([first.objection, second.objection, third.objection]);
    return body.objections.filter(({ id }) => mine.has(id));
  };
  const expectedOrder = [first.objection, second.objection, third.objection]
    .sort((a, b) => (a === first.objection ? -1 : b === first.objection ? 1 : a.localeCompare(b)));
  const all = await list();
  assert.deepEqual(all.map(({ id }) => id), expectedOrder);
  assert.deepEqual((await list("open")).map(({ id }) => id), [third.objection]);
  assert.deepEqual((await list("upheld")).map(({ id }) => id), [second.objection]);
  assert.deepEqual((await list("rejected")).map(({ id }) => id), [first.objection]);
  refused(await call(second.admin, "/api/v1/admin/objections?status=lost"), 400, "invalid_status");
  refused(await call(null, "/api/v1/admin/objections"), 401, "unauthenticated");
  refused(await call(outsider, "/api/v1/admin/objections"), 403, "not_admin");
  assert.equal((await call(noRole, "/api/v1/admin/objections")).status, 200, "any Admin lists");

  const shown = all[0];
  assert.deepEqual(Object.keys(shown).sort(), ["brand", "campaign", "contract", "created_at", "creator",
    "deliverables", "description", "id", "period", "reason_code", "resolution_note", "resolved_at", "status"]);
  const { created_at, resolved_at, deliverables, ...rest } = shown;
  assert.ok(created_at && resolved_at);
  assert.deepEqual(rest, {
    id: first.objection,
    reason_code: "late",
    description: "Late",
    status: "rejected",
    resolution_note: "No",
    period: {
      id: first.period, period_kind: "video", sequence: 1, starts_on: "2026-11-02", ends_on: "2026-11-09",
      validated_at: null, objection_deadline: null,
    },
    contract: { id: first.contract, kind: "classic" },
    campaign: { id: first.campaign, title: "Test", brief: "Brief" },
    brand: { id: first.brand, name: "Café Lupita" },
    creator: { id: first.creator, username: `ana_${first.tag}`, display_name: "Ana G." },
  });
  assert.equal("raised_by" in shown || "resolved_by" in shown || "period_id" in shown, false);
  assert.equal(JSON.stringify(deliverables).includes("video_asset_id"), false);
  assert.equal(Object.keys(deliverables[0]).sort().join(),
    "deliverable_id,due_at,publication,sequence,submitted_at,upheld");
  assert.deepEqual(deliverables.map(({ deliverable_id, upheld, sequence }) => ({ deliverable_id, upheld, sequence })), [
    { deliverable_id: seq1, upheld: false, sequence: 1 },
    { deliverable_id: first.deliverable, upheld: false, sequence: 2 },
  ]);
  assert.equal(iso(deliverables[0].submitted_at), iso("2027-01-03T08:00:00Z"));
  assert.equal(iso(deliverables[1].submitted_at), iso("2027-01-06T08:00:00Z"));
  assert.equal(deliverables[0].publication, null);
  assert.deepEqual(Object.keys(deliverables[1].publication).sort(), ["platform", "published_at", "url"]);
  assert.deepEqual([deliverables[1].publication.platform, deliverables[1].publication.url],
    ["tiktok", "https://tiktok.example/post"]);
});

test("a resolution decides every objected Deliverable once and needs a note", async () => {
  const [m, other] = await Promise.all([market(), market()]);
  await object(m);
  const second = await addDeliverable(m, 2);
  const valid = resolution([decide(m.deliverable, true), decide(second, true)], "  Nota con espacios  ");
  const two = [decide(m.deliverable, true), decide(second, true)];

  for (const [body, code] of [
    [resolution([], "Falta decidir"), "invalid_deliverables"],
    [resolution([decide(m.deliverable, true)], "Falta una"), "invalid_deliverables"],
    [resolution([decide(m.deliverable, true), decide(m.deliverable, false)], "Repetida"), "invalid_deliverables"],
    [resolution([decide(m.deliverable, true), decide(m.deliverable, false), decide(second, true)],
      "Repetida y completa"), "invalid_deliverables"],
    [resolution([decide(other.deliverable, true)], "Ajena"), "invalid_deliverables"],
    [resolution([...two, decide(other.deliverable, true)], "Ajena y completa"), "invalid_deliverables"],
    [resolution([decide(m.deliverable, true), { deliverable_id: second }], "Sin decidir"), "invalid_deliverables"],
    [resolution(two, ""), "invalid_resolution_note"],
    [resolution(two, "   "), "invalid_resolution_note"],
    [resolution(two, "x".repeat(2001)), "invalid_resolution_note"],
  ]) {
    refused(await resolve(m.admin, m.objection, body), 400, code);
  }
  for (const missing of ["x", randomUUID()]) {
    refused(await resolve(m.admin, missing, valid), 404, "objection_not_found");
  }
  const [untouched] = await rows(`select o.status, p.status as period_status,
      (select count(*)::int from admin_audit_log a
        where a.target_type = 'objection' and a.target_id = '${m.objection}') as audits
    from objections o join periods p on p.id = o.period_id where o.id = '${m.objection}'`);
  assert.deepEqual(untouched, { status: "open", period_status: "objected", audits: 0 });

  const resolved = await resolve(m.admin, m.objection, valid, {
    "User-Agent": "resolve-test", "X-Forwarded-For": "203.0.113.7", "X-Request-Id": "client-supplied",
  });
  assert.equal(resolved.status, 200, JSON.stringify(resolved.body));
  assert.deepEqual(Object.keys(resolved.body).sort(), ["created_at", "deliverables", "description", "id",
    "period_id", "reason_code", "resolution_note", "resolved_at", "status"]);
  assert.deepEqual(resolved.body.deliverables, [decide(m.deliverable, true), decide(second, true)]);
  assert.deepEqual([resolved.body.id, resolved.body.period_id, resolved.body.status, resolved.body.resolution_note],
    [m.objection, m.period, "upheld", "Nota con espacios"]);
  assert.ok(resolved.body.resolved_at);
  const [audit] = await rows(`select actor_user_id, action, ip, user_agent, request_id from admin_audit_log
    where target_type = 'objection' and target_id = '${m.objection}'`);
  assert.equal(audit.actor_user_id, m.admin.id);
  assert.equal(audit.action, "objection.resolved");
  assert.equal(audit.user_agent, "resolve-test");
  assert.ok(audit.ip);
  assert.notEqual(audit.request_id, "client-supplied");
  assert.match(audit.request_id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  refused(await resolve(m.admin, m.objection, valid), 409, "objection_already_resolved");
});

test("upholding a video or week Objection invalidates the Deliverable, recalculates pay and replaces the settlement", async () => {
  const [video, week] = await Promise.all([market(), market()]);
  const deadline = "2027-02-01T15:30:00Z";
  await object(video, { kind: "video", validatedPay: 60000, deadline });
  await object(week, { kind: "week", validatedPay: 570000, deadline });
  const snapshot = (m) => rows(`select b.id, b.kind, b.total_cents, b.supersedes_id,
      (select coalesce(sum(amount_cents), 0) from breakdown_lines l where l.breakdown_id = b.id) as lines
    from breakdowns b where b.period_id = '${m.period}' order by b.kind, b.created_at, b.id`);
  const before = [await snapshot(video), await snapshot(week)];

  for (const [index, m] of [[0, video], [1, week]]) {
    const response = await resolve(m.admin, m.objection,
      resolution([decide(m.deliverable, true)], "La Marca tiene razón"));
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.equal(response.body.status, "upheld");
    const [row] = await rows(`select p.status, p.validated_pay_cents, p.objection_deadline,
        d.validation, d.validated_by, d.invalid_reason
      from periods p join deliverables d on d.period_id = p.id
      where p.id = '${m.period}' and d.id = '${m.deliverable}'`);
    assert.equal(row.status, "validated");
    // Its only Deliverable is now invalid, so the Period pays 0.
    assert.equal(row.validated_pay_cents, 0);
    assert.equal(iso(row.objection_deadline), iso(deadline));
    assert.deepEqual([row.validation, row.invalid_reason, row.validated_by],
      ["invalid", "late", m.admin.id]);
    const after = await snapshot(m);
    assert.deepEqual(after.filter((b) => b.kind === "charge"), before[index].filter((b) => b.kind === "charge"));
    const oldSettlement = before[index].find((b) => b.kind === "settlement");
    const current = after.filter((b) => b.kind === "settlement"
      && !after.some((other) => other.supersedes_id === b.id));
    assert.equal(current.length, 1);
    assert.notEqual(current[0].id, oldSettlement.id);
    assert.equal(current[0].supersedes_id, oldSettlement.id);
    assert.deepEqual([current[0].total_cents, current[0].lines], [0, 0]);
  }
});

test("rejecting an Objection changes neither the Deliverable nor validated pay", async () => {
  const m = await market();
  const deadline = "2027-02-01T15:30:00Z";
  await object(m, { validatedPay: 60000, deadline });
  const snapshot = () => rows(`select b.id, b.kind, b.total_cents, b.supersedes_id,
      (select count(*)::int from breakdown_lines l where l.breakdown_id = b.id) as lines
    from breakdowns b where b.period_id = '${m.period}' order by b.kind, b.created_at, b.id`);
  const before = await snapshot();
  const response = await resolve(m.admin, m.objection,
    resolution([decide(m.deliverable, false)], "Sin fundamento"));
  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(response.body.status, "rejected");
  assert.deepEqual(await snapshot(), before);
  const [row] = await rows(`select p.status, p.validated_pay_cents, p.validated_at, p.objection_deadline,
      d.validation, d.validated_by, d.invalid_reason, o.status as objection_status,
      o.resolved_by, o.resolution_note
    from periods p join deliverables d on d.period_id = p.id
    join objections o on o.period_id = p.id
    where p.id = '${m.period}' and d.id = '${m.deliverable}'`);
  assert.deepEqual([row.status, row.validated_pay_cents, iso(row.validated_at), iso(row.objection_deadline),
    row.validation, row.validated_by, row.invalid_reason],
  ["validated", 60000, iso("2027-01-08T12:00:00Z"), iso(deadline), "valid", null, null]);
  assert.deepEqual([row.objection_status, row.resolved_by, row.resolution_note],
    ["rejected", m.admin.id, "Sin fundamento"]);
});

test("a mixed decision upholds the Objection, invalidates only the upheld Deliverable and replaces the settlement", async () => {
  const m = await market();
  const deadline = "2027-02-01T15:30:00Z";
  await object(m, { kind: "week", validatedPay: 570000, deadline });
  const second = await addDeliverable(m, 2);
  const snapshot = () => rows(`select b.id, b.kind, b.total_cents, b.supersedes_id,
      (select coalesce(sum(amount_cents), 0) from breakdown_lines l where l.breakdown_id = b.id) as lines
    from breakdowns b where b.period_id = '${m.period}' order by b.kind, b.created_at, b.id`);
  const before = await snapshot();
  const response = await resolve(m.admin, m.objection,
    resolution([decide(m.deliverable, true), decide(second, false)], "Una sí y otra no"));
  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(response.body.status, "upheld");
  assert.deepEqual(response.body.deliverables,
    [decide(m.deliverable, true), decide(second, false)]);
  const decisions = await rows(`select id, validation, invalid_reason from deliverables
    where id in ('${m.deliverable}', '${second}') order by sequence`);
  assert.deepEqual(decisions, [
    { id: m.deliverable, validation: "invalid", invalid_reason: "late" },
    { id: second, validation: "valid", invalid_reason: null },
  ]);
  const [period] = await rows(`select status, validated_pay_cents, objection_deadline
    from periods where id = '${m.period}'`);
  // One of the two Deliverables remains valid: 60000 * 1 / 2.
  assert.deepEqual([period.status, period.validated_pay_cents, iso(period.objection_deadline)],
    ["validated", 30000, iso(deadline)]);
  const after = await snapshot();
  assert.deepEqual(after.filter((b) => b.kind === "charge"), before.filter((b) => b.kind === "charge"));
  const oldSettlement = before.find((b) => b.kind === "settlement");
  const current = after.filter((b) => b.kind === "settlement" && !after.some((other) => other.supersedes_id === b.id));
  assert.equal(current.length, 1);
  assert.equal(current[0].supersedes_id, oldSettlement.id);
  assert.equal(current[0].total_cents, current[0].lines);
});

test("upholding a bonus Objection leaves its Deliverable valid", async () => {
  const m = await market();
  const deadline = "2027-02-01T15:30:00Z";
  await object(m, { kind: "bonus", validatedPay: 12000, deadline });
  await sql(`update objections set reason_code = 'invalid_views' where id = '${m.objection}'`);
  const response = await resolve(m.admin, m.objection,
    resolution([decide(m.deliverable, true)], "Vistas infladas"));
  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(response.body.status, "upheld");
  const [row] = await rows(`select p.status, p.validated_pay_cents, p.objection_deadline,
      d.validation, d.validated_by, d.invalid_reason
    from periods p join deliverables d on d.period_id = p.id
    where p.id = '${m.period}' and d.id = '${m.deliverable}'`);
  assert.deepEqual([row.status, row.validated_pay_cents, iso(row.objection_deadline)],
    ["validated", null, iso(deadline)]);
  assert.deepEqual([row.validation, row.validated_by, row.invalid_reason], ["valid", null, null]);
});

test("two simultaneous resolutions let one win, the other get 409, and log once", async () => {
  const m = await market();
  await object(m);
  const otherAdmin = await makeAdmin("support");
  const body = resolution([decide(m.deliverable, true)], "Resuelto a la vez");
  const attempts = await Promise.all([m.admin, otherAdmin].map(async (admin) => ({
    admin, ...(await resolve(admin, m.objection, body)),
  })));
  assert.deepEqual(attempts.map(({ status }) => status).sort((a, b) => a - b), [200, 409]);
  const winner = attempts.find(({ status }) => status === 200);
  const loser = attempts.find(({ status }) => status === 409);
  assert.equal(winner.body.status, "upheld");
  refused(loser, 409, "objection_already_resolved");
  const audit = await rows(`select actor_user_id, action, target_type, target_id, request_id
    from admin_audit_log where target_type = 'objection' and target_id = '${m.objection}'`);
  assert.equal(audit.length, 1);
  assert.deepEqual([audit[0].actor_user_id, audit[0].action, audit[0].target_type, audit[0].target_id],
    [winner.admin.id, "objection.resolved", "objection", m.objection]);
  assert.match(audit[0].request_id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
});
