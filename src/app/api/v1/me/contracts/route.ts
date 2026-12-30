import { signDownload } from "@/app/api/storage/storage";
import { route, serverData, serverDatabase } from "@/lib/api";
import { listContracts } from "@/lib/contracts";
import { requireCreator } from "@/lib/creator";

type BrandRow = { id: string; name: string; logo_file_key: string | null };

export const GET = route(async (request) => {
  const { db, creatorId } = await requireCreator(request);
  const contracts = await listContracts(db, "creator_id", creatorId);
  if (!contracts.length) return Response.json({ contracts });

  // The row policies hide a brand from its creator, so the server reads only the fields they may see.
  const brandIds = [...new Set(contracts.map(({ brand_id }) => brand_id))];
  const brands = serverData(await serverDatabase().from("brands")
    .select("id,name,logo_file_key").in("id", brandIds)) as BrandRow[];
  // The logo is signed once per brand, not once per contract.
  const brandById = new Map(await Promise.all(brands.map(async ({ id, name, logo_file_key }) => [
    id, { name, logo_url: logo_file_key ? await signDownload(logo_file_key) : null },
  ] as const)));
  return Response.json({
    contracts: contracts.map((contract) => ({ ...contract, brand: brandById.get(contract.brand_id)! })),
  });
});
