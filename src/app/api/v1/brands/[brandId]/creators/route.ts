import { z } from "zod";
import { parseInput, queryData, route } from "@/lib/api";
import { type BrandContext, requireBrandMember } from "@/lib/brand";
import { listedCreators } from "@/lib/listed-creators";

const query = z.object({
  search: z.string().trim().max(80, "Busca con 80 caracteres o menos.").default(""),
  campaign_id: z.uuid("Esa Campaña no existe.").optional(),
});

export const GET = route(async (request, context: BrandContext) => {
  const { db } = await requireBrandMember(request, context, "campaigns.manage");
  const { search, campaign_id } = parseInput(
    query,
    Object.fromEntries(new URL(request.url).searchParams),
  );

  const found = await listedCreators(search.replace(/^@/, ""));
  // Read as the caller, who only sees the assignments of their own campaigns.
  const assignments = campaign_id
    ? queryData(
        await db.from("campaign_assignments").select("creator_code").eq("campaign_id", campaign_id),
      )
    : [];
  const codes = new Set((assignments ?? []).map((row) => row.creator_code));
  const creators = found.map(({ id, username, display_name, level, niches, creator_code }) => ({
    id,
    username,
    display_name,
    level,
    niches,
    assigned: codes.has(creator_code),
  }));
  return Response.json({ creators });
});
