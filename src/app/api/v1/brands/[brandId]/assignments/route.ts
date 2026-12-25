import { z } from "zod";
import { ApiError, parseInput, queryData, readBody, route, wholeBody } from "@/lib/api";
import { type BrandContext, requireBrandMember } from "@/lib/brand";
import { listedCreators } from "@/lib/listed-creators";

const body = wholeBody(z.object({ campaign_id: z.string(), creator_id: z.string() }));
const rules = z.object({
  campaign_id: z.uuid("Esa Campaña no existe."),
  creator_id: z.uuid("Esa Creadora no existe."),
});

/** Shares a saved brief with a creator. The row policies check that the campaign is the caller's. */
export const POST = route(async (request, context: BrandContext) => {
  const { db } = await requireBrandMember(request, context, "campaigns.manage");
  const { campaign_id, creator_id } = parseInput(rules, await readBody(request, body));

  const campaign = queryData(
    await db.from("workspace_campaigns").select("brief_json").eq("id", campaign_id).maybeSingle(),
  );
  if (!campaign) throw new ApiError(404, "campaign_not_found", "No encontramos esa Campaña.");
  const [creator] = await listedCreators("", creator_id);
  if (!creator) throw new ApiError(404, "creator_not_found", "No encontramos a esa Creadora.");

  const saved = await db
    .from("campaign_assignments")
    .insert({
      campaign_id,
      creator_code: creator.creator_code,
      creator_label: creator.display_name.slice(0, 80),
      brief_json: campaign.brief_json,
    })
    .select("id")
    .single();
  // The Data API gives one code to a repeated row and to a row that a policy refuses.
  if (saved.error?.code === "WRITE_CONFLICT") {
    const repeated = queryData(
      await db
        .from("campaign_assignments")
        .select("id")
        .eq("campaign_id", campaign_id)
        .eq("creator_code", creator.creator_code)
        .maybeSingle(),
    );
    if (repeated) throw new ApiError(409, "already_assigned", "Esa Creadora ya tiene esta Campaña.");
    // The policy also asks for a workspace profile of a brand.
    throw new ApiError(403, "permission_required", "Tu cuenta no puede asignar esta Campaña.");
  }
  return Response.json(queryData(saved), { status: 201 });
});
