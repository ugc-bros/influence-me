import { queryData, route, serverData, serverDatabase } from "@/lib/api";
import { requireCreator } from "@/lib/creator";

export const GET = route(async (request) => {
  const { db, creatorId } = await requireCreator(request);
  const creator = queryData(await db.from("creators").select("referral_code").eq("id", creatorId).single())!;
  // The row policies hide a brand from the creator who referred it, so the server reads only what they may know.
  const brands = serverData(await serverDatabase().from("brands")
    .select("id,name,created_at,referral_bonus:referral_bonuses(status,amount_cents,reviewed_at,rejection_reason)")
    .eq("referred_by_creator_id", creatorId).order("created_at", { ascending: false }).order("id"));
  return Response.json({ referral_code: creator.referral_code, brands });
});
