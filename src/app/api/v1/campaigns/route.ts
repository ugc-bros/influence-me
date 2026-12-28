import { route } from "@/lib/api";
import { listOpenCampaigns } from "@/lib/brand-campaigns";
import { requireCreator } from "@/lib/creator";

export const GET = route(async (request) => {
  const { db, creator } = await requireCreator(request);
  return Response.json({ campaigns: await listOpenCampaigns(db, creator) });
});
