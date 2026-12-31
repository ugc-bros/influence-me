import { ApiError, callServer, queryData, requireSession, serverData, serverDatabase } from "@/lib/api";
import { findMember, isUuid, type Permission, requirePermission } from "@/lib/brand";
import { chooseRequirements, offeredRange, reachesMinimum, type Terms } from "@/lib/campaign-input";
import type { RateCard } from "@/lib/first-campaign";
import { checkAddOns, currentRateCard } from "@/lib/rate-card";
import { markOverdue } from "@/lib/subscription";

// The campaigns of the marketplace. The saved briefs of the current screens are in campaigns.ts.

export const campaignFields =
  "id,brand_id,kind,title,brief,requirements,min_level,visibility,status,slots,half_time," +
  "offered_amount_cents,brand_bonus_cents,rate_card_id,created_at,updated_at,campaign_add_ons(add_on_key)";

type Row = Terms & {
  id: string;
  brand_id: string;
  status: string;
  slots: number;
  updated_at: string;
  offered_amount_cents: number;
  campaign_add_ons: { add_on_key: string }[];
};
export type Database = Awaited<ReturnType<typeof requireSession>>["db"];

export type CampaignContext = { params: Promise<{ campaignId: string }> };

export function campaignOf({ campaign_add_ons, ...campaign }: Row) {
  return { ...campaign, add_on_keys: campaign_add_ons.map((row) => row.add_on_key).sort() };
}

export const campaignNotFound = () =>
  new ApiError(404, "campaign_not_found", "No encontramos esa Campaña.");

export const campaignNotDraft = () =>
  new ApiError(409, "campaign_not_draft", "La Campaña ya no está en borrador.");

/** One campaign as the caller sees it. The row policies hide the ones they cannot read. */
export async function readCampaign(db: Database, id: string) {
  const row = isUuid(id)
    ? queryData(await db.from("campaigns").select(campaignFields).eq("id", id).maybeSingle())
    : null;
  if (!row) throw campaignNotFound();
  return campaignOf(row as unknown as Row);
}

/** The campaigns of a brand, the newest first. */
export async function listCampaigns(db: Database, brandId: string) {
  const rows = await db
    .from("campaigns")
    .select(campaignFields)
    .eq("brand_id", brandId)
    .order("created_at", { ascending: false })
    .order("id");
  return (queryData(rows) as unknown as Row[]).map(campaignOf);
}

/** The open campaigns that a creator can apply to, the last published first. */
export async function listOpenCampaigns(db: Database, { level, status }: { level: string; status: string }) {
  // Until Verification exists, everyone who is not suspended or banned looks for work.
  if (status === "suspended" || status === "banned") return [];
  const levels = ["bronze", "silver", "gold"];
  // The row policy has the same rule, but it also shows a member the campaigns of their brand.
  const rows = await db
    .from("campaigns")
    .select(campaignFields)
    .eq("status", "published")
    .eq("visibility", "open")
    .in("min_level", levels.slice(0, levels.indexOf(level) + 1))
    .order("updated_at", { ascending: false })
    .order("id");
  return (queryData(rows) as unknown as Row[]).map(campaignOf);
}

/**
 * Like requireSession, for who can read the campaign in the path. With a permission, only for
 * members of its brand whose role grants it.
 */
export async function requireCampaign(
  request: Request,
  context: CampaignContext,
  permission?: Permission,
) {
  const session = await requireSession(request);
  const campaign = await readCampaign(session.db, (await context.params).campaignId);
  if (permission) {
    requirePermission(await findMember(session.db, campaign.brand_id, session.userId), permission);
  }
  return { ...session, campaign };
}

/** The columns that depend on the Rate card, checked against the current one. */
export async function priceCampaign(
  terms: Terms & { offered_amount_cents?: number | null; add_on_keys: string[] },
  current?: RateCard,
) {
  const { kind, min_level, half_time, add_on_keys } = terms;
  const card = current ?? (await currentRateCard());
  const range = offeredRange(card, terms);
  if (!range) {
    throw new ApiError(400, "invalid_half_time", "El medio tiempo es solo para Canvas y no está en todos los Niveles.");
  }
  const offered_amount_cents = terms.offered_amount_cents ?? range.standard;
  if (offered_amount_cents < range.min || offered_amount_cents > range.standard) {
    throw new ApiError(
      400,
      "invalid_offered_amount_cents",
      "La tarifa va del piso al precio estándar del Nivel. Para pagar más, usa el bono de la Marca.",
    );
  }
  checkAddOns(card, add_on_keys);
  return { kind, min_level, half_time, offered_amount_cents, rate_card_id: card.id };
}

const refusals: Record<string, [code: string, message: string]> = {
  changed: ["campaign_changed", "La Campaña cambió mientras la publicabas. Revísala e intenta de nuevo."],
  brand_not_active: ["brand_not_active", "La Marca tiene que estar activa para publicar."],
  subscription_not_current: ["subscription_not_current", "Tu Suscripción no está al corriente."],
  limit_reached: ["open_campaign_limit_reached", "Llegaste al límite de Campañas abiertas de tu Plan."],
  not_published: ["campaign_not_published", "Solo se puede cerrar una Campaña publicada."],
  not_archivable: ["campaign_not_archivable", "Solo se puede archivar un borrador o una Campaña cerrada."],
};

/** Runs a database function that changes the status, which refuses it or saves it whole. */
async function changeStatus(name: string, args: Record<string, unknown>) {
  const [{ outcome }] = await callServer<{ outcome: string }>(name, args);
  if (outcome === "not_draft") throw campaignNotDraft();
  if (outcome !== "saved") throw new ApiError(409, ...refusals[outcome]);
}

type Campaign = Awaited<ReturnType<typeof readCampaign>>;

/** Publishes a draft whose price is still valid in the current Rate card. */
export async function publishCampaign(campaign: Campaign) {
  if (campaign.status !== "draft") throw campaignNotDraft();
  const card = await currentRateCard();
  await priceCampaign(campaign, card);
  if (!reachesMinimum(card, campaign)) {
    throw new ApiError(
      409,
      "canvas_minimum_not_met",
      "La Campaña no llega al mínimo de Canvas. Sube la tarifa o busca más Creadoras.",
    );
  }
  await markOverdue();
  await changeStatus("publish_campaign", {
    published_id: campaign.id,
    seen_updated_at: campaign.updated_at,
    used_rate_card_id: card.id,
  });
}

export const closeCampaign = ({ id }: Campaign) => changeStatus("close_campaign", { closed_id: id });

export const archiveCampaign = ({ id }: Campaign) => changeStatus("archive_campaign", { archived_id: id });

/** Refuses niches that do not exist or can no longer be chosen. */
export async function checkNiches(ids?: string[] | null) {
  if (!ids?.length) return;
  const found = serverData(
    await serverDatabase().from("niches").select("id").in("id", ids).eq("is_active", true),
  );
  if (found?.length !== ids.length) throw new ApiError(400, "invalid_requirements", chooseRequirements);
}
