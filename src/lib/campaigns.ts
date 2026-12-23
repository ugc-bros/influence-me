import { z } from "zod";
import type { getAmplifyBrowserClient } from "./amplify-client";

const format = z.enum(["classic_ugc", "canvas"]);
const tier = z.enum(["bronze", "silver", "gold"]);
const strings = z.array(z.string());
const brief = z.object({
  brandName: z.string(), category: z.string(), targetAudience: z.string(),
  valueProp: z.string(), campaignTitle: z.string().min(1), format,
  recommendedTier: tier, targetDurationSec: z.int().min(10).max(120),
  requiredMentions: strings, requiredDisclosure: z.string(), cta: z.string(),
  hooks: z.array(z.object({ angle: z.string(), script: z.string() })).min(1),
  shotList: strings, dosAndDonts: z.object({ dos: strings, donts: strings }),
  source: z.enum(["amazon-bedrock", "demo-simulator"]), modelId: z.string().optional(),
  // Campaigns generated before My campaigns did not store these inputs.
  goal: z.string().optional(), videoCount: z.union([z.int().min(1).max(12), z.literal(30)]).optional(),
});
const summary = z.object({
  id: z.uuid(), title: z.string(), format, tier,
  weekly_payout_cents: z.int().positive(), created_at: z.iso.datetime({ offset: true }),
});
const row = summary.extend({
  product_url: z.string(), brief_json: brief,
});
export type Campaign = z.infer<typeof row>;
export type CampaignSummary = z.infer<typeof summary>;
export type Workspace =
  | { kind: "demo"; storage: Pick<Storage, "getItem" | "setItem"> }
  | { kind: "amplify"; client: NonNullable<ReturnType<typeof getAmplifyBrowserClient>>; ownerId: string };

export function makeCampaign(generated: unknown, input: {
  productUrl: string; goal: string; videoCount: number; weeklyPayoutCents: number;
}): Campaign {
  const parsed = brief.parse(generated);
  return row.parse({
    id: crypto.randomUUID(), title: parsed.campaignTitle, product_url: input.productUrl,
    format: parsed.format, tier: parsed.recommendedTier, weekly_payout_cents: input.weeklyPayoutCents,
    created_at: new Date().toISOString(),
    brief_json: { ...parsed, goal: input.goal, videoCount: input.videoCount },
  });
}

const demoKey = "influence-me.demo.campaigns.v1";
function demoRows(storage: Extract<Workspace, { kind: "demo" }>["storage"]) {
  const json = storage.getItem(demoKey);
  return json === null ? [] : z.array(row).parse(JSON.parse(json));
}

export async function listCampaigns(store: Workspace): Promise<CampaignSummary[]> {
  if (store.kind === "demo") return demoRows(store.storage).map((c) => summary.parse(c));
  const { data, error } = await store.client.from("workspace_campaigns")
    .select(Object.keys(summary.shape).join(","))
    .eq("owner_id", store.ownerId).order("created_at", { ascending: false });
  if (error) throw error;
  return z.array(summary).parse(data);
}

export async function readCampaign(store: Workspace, id: string): Promise<Campaign | null> {
  if (!z.uuid().safeParse(id).success) return null;
  if (store.kind === "demo") return demoRows(store.storage).find((c) => c.id === id) ?? null;
  const { data, error } = await store.client.from("workspace_campaigns")
    .select(Object.keys(row.shape).join(","))
    .eq("owner_id", store.ownerId).eq("id", id);
  if (error) throw error;
  const [saved] = z.array(row).max(1).parse(data);
  return saved?.id === id ? saved : null;
}

export async function saveCampaign(store: Workspace, campaign: Campaign): Promise<void> {
  const saved = row.parse(campaign);
  if (store.kind === "demo") {
    const previous = demoRows(store.storage).filter((c) => c.id !== saved.id);
    store.storage.setItem(demoKey, JSON.stringify([saved, ...previous]));
    return;
  }
  const b = saved.brief_json;
  const { data, error } = await store.client.from("workspace_campaigns").insert({
    id: saved.id, owner_id: store.ownerId, title: saved.title, product_url: saved.product_url,
    format: saved.format, tier: saved.tier, target_duration_sec: b.targetDurationSec,
    required_mentions: b.requiredMentions, required_disclosure: b.requiredDisclosure,
    cta: b.cta, brief_json: b, weekly_payout_cents: saved.weekly_payout_cents,
  }).select("id").single();
  if (error) {
    // Retries reuse the draft ID. A first response can be lost after the insert.
    if (error.code === "WRITE_CONFLICT" || error.code === "23505") {
      const existing = await readCampaign(store, saved.id);
      // Both objects came through the same schema. The server assigns its own timestamp.
      if (existing && JSON.stringify({ ...existing, created_at: saved.created_at }) === JSON.stringify(saved)) {
        return;
      }
    }
    throw error;
  }
  if (data?.id !== saved.id) throw new Error("Could not confirm the saved campaign.");
}
