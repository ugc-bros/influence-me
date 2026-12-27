import { CampaignWorkspace } from "@/components/app/brand/CampaignWorkspace";

export const metadata = { title: "Campaign · Brand Hub | Onset" };

// One workspace for the sample campaigns (readable ids) and for briefs saved
// from the campaign builder (UUIDs).
export default async function BrandCampaignPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CampaignWorkspace id={id} />;
}
