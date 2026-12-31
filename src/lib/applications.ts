// What a creator does with the campaigns: apply to an open one and follow their candidacies.

import { ApiError, callServer, queryData } from "@/lib/api";
import { campaignFields, campaignOf, type Database } from "@/lib/brand-campaigns";

const fields =
  "id,campaign_id,creator_id,origin,status,proposed_amount_cents,responded_at,created_at,updated_at," +
  `campaign:campaigns!inner(${campaignFields})`;

type Row = Record<string, unknown> & { campaign: Parameters<typeof campaignOf>[0] };

/** The candidacies of a creator with their campaigns, the newest first. With an id, only that one. */
export async function listCandidacies(db: Database, creatorId: string, id?: string) {
  let query = db.from("candidacies").select(fields).eq("creator_id", creatorId);
  if (id) query = query.eq("id", id);
  const rows = queryData(await query.order("created_at", { ascending: false }).order("id"));
  return (rows as unknown as Row[]).map((row) => ({ ...row, campaign: campaignOf(row.campaign) }));
}

const refusals: Record<string, [status: number, code: string, message: string]> = {
  suspended: [403, "creator_suspended", "Tu perfil está suspendido y no puede postularse."],
  not_active: [403, "creator_not_active", "Podrás postularte cuando aprobemos tu perfil."],
  not_open: [409, "campaign_not_open", "La Campaña ya no acepta Postulaciones."],
  level_not_met: [403, "level_not_met", "Tu Nivel no alcanza el mínimo de la Campaña."],
  exists: [409, "candidacy_exists", "Ya tienes una Candidatura en esta Campaña."],
};

const pesos = (cents: number) => `$${(cents / 100).toLocaleString("es-MX")}`;

/** Applies with the creator's Price, and returns the id of the Application. */
export async function applyToCampaign(creatorId: string, campaignId: string, amount: number) {
  const [{ outcome, saved_id, band_min_cents: min, band_max_cents: max }] = await callServer<{
    outcome: string;
    saved_id: string;
    band_min_cents: number;
    band_max_cents: number;
  }>("apply_to_campaign", { applicant_id: creatorId, applied_id: campaignId, amount });
  if (outcome === "out_of_band") {
    throw new ApiError(
      400,
      "invalid_proposed_amount_cents",
      min === max ? `En medio tiempo tu Precio es ${pesos(min)}.` : `Tu Precio va de ${pesos(min)} a ${pesos(max)}.`,
    );
  }
  if (outcome !== "saved") throw new ApiError(...refusals[outcome]);
  return saved_id;
}
