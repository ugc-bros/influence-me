import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { listCampaigns, readCampaign } from "../../src/lib/campaigns.ts";
import { getHistory, getProfile, listAssignments } from "../../src/lib/deliverables.ts";
import { ok, signIn, sql } from "./helpers.mjs";

const seed = () => execFileSync(process.execPath, ["scripts/seed-demo.mjs"], { encoding: "utf8" });
const tables = [
  "campaign_assignments", "workspace_deliverables", "campaigns", "candidacies", "contracts", "periods", "deliverables",
  "deliverable_versions", "publications", "view_readings", "breakdowns", "breakdown_lines",
];

test("the sample brand and creator can sign in, and a second seed changes nothing", async (t) => {
  seed();
  const accounts = await Promise.all(["orbit-notes@example.com", "daniela-ugc@example.com"].map(signIn));
  t.after(() => Promise.all(accounts.map(({ client }) => ok(client.auth.signOut()))));

  // Each account reads only its own rows, so the other files of the suite do not change the result.
  // The exception is the campaigns: a creator also reads the open ones of every brand.
  const rows = () => Promise.all(accounts.flatMap(({ client }) => tables.map(async (table) => {
    const query = client.from(table).select("id,created_at").order("id");
    const found = await ok(table === "campaigns" ? query.eq("created_by", accounts[0].id) : query);
    assert.ok(found.length > 0, table);
    return found;
  })));
  const first = await rows();
  assert.match(seed(), /Nothing changed/);
  assert.deepEqual(await rows(), first);

  // The same functions as the screens, which refuse a row of the wrong shape.
  for (const [index, role] of ["brand", "creator"].entries()) {
    const store = { kind: "amplify", client: accounts[index].client, ownerId: accounts[index].id };
    assert.equal((await getProfile(store)).role, role);
    for (const job of await listAssignments(store)) assert.ok((await getHistory(store, job.id)).length > 0);
    const saved = await listCampaigns(store);
    assert.equal(saved.length > 0, role === "brand");
    for (const campaign of saved) assert.ok(await readCampaign(store, campaign.id));
  }

  const [wrong] = await sql(`select
    (select count(*) from breakdowns b join periods p on p.id = b.period_id join contracts c on c.id = p.contract_id
      join rate_cards r on r.id = c.rate_card_id and r.version = 0
      where b.total_cents <> (select sum(amount_cents) from breakdown_lines where breakdown_id = b.id)) as breakdowns,
    (select count(*) from money_movements m where idempotency_key like 'seed-%'
      and amount_cents <> (select sum(amount_cents) from movement_allocations where movement_id = m.id)) as movements`);
  assert.deepEqual([Number(wrong.breakdowns), Number(wrong.movements)], [0, 0]);
  // The sample Creator has no RFC, so every charged Period says so and its Objections can be resolved.
  const [seeded] = await sql(`select count(*)::int as missing from periods p
    join contracts c on c.id = p.contract_id
    join rate_cards r on r.id = c.rate_card_id
    where r.version = 0 and p.status <> 'scheduled' and p.creator_had_rfc is not false`);
  assert.equal(Number(seeded.missing), 0);
});
