import { ApiError, queryData, requireSession, serverData, serverDatabase } from "@/lib/api";
import { findMember, isUuid, type Permission, requirePermission } from "@/lib/brand";
import { chooseRequirements, offeredRange, type Terms } from "@/lib/campaign-input";
import { checkAddOns, currentRateCard } from "@/lib/rate-card";

// The campaigns of the marketplace. The saved briefs of the current screens are in campaigns.ts.

const fields =
  "id,brand_id,kind,title,brief,requirements,min_level,visibility,status,slots,half_time," +
  "offered_amount_cents,brand_bonus_cents,rate_card_id,created_at,updated_at,campaign_add_ons(add_on_key)";

type Row = Terms & {
  id: string;
  brand_id: string;
  status: string;
  offered_amount_cents: number;
  campaign_add_ons: { add_on_key: string }[];
};
type Database = Awaited<ReturnType<typeof requireSession>>["db"];

export type CampaignContext = { params: Promise<{ campaignId: string }> };

function campaignOf({ campaign_add_ons, ...campaign }: Row) {
  return { ...campaign, add_on_keys: campaign_add_ons.map((row) => row.add_on_key).sort() };
}

const campaignNotFound = () =>
  new ApiError(404, "campaign_not_found", "No encontramos esa Campaña.");

export const campaignNotDraft = () =>
  new ApiError(409, "campaign_not_draft", "Solo se puede editar una Campaña en borrador.");

/** One campaign as the caller sees it. The row policies hide the ones they cannot read. */
export async function readCampaign(db: Database, id: string) {
  const row = isUuid(id)
    ? queryData(await db.from("campaigns").select(fields).eq("id", id).maybeSingle())
    : null;
  if (!row) throw campaignNotFound();
  return campaignOf(row as unknown as Row);
}

/** The campaigns of a brand, the newest first. */
export async function listCampaigns(db: Database, brandId: string) {
  const rows = await db
    .from("campaigns")
    .select(fields)
    .eq("brand_id", brandId)
    .order("created_at", { ascending: false })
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
) {
  const { kind, min_level, half_time, add_on_keys } = terms;
  const card = await currentRateCard();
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

/** Refuses niches that do not exist or can no longer be chosen. */
export async function checkNiches(ids?: string[] | null) {
  if (!ids?.length) return;
  const found = serverData(
    await serverDatabase().from("niches").select("id").in("id", ids).eq("is_active", true),
  );
  if (found?.length !== ids.length) throw new ApiError(400, "invalid_requirements", chooseRequirements);
}
