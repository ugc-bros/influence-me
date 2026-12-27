import { BrandCampaignDetailView } from "@/components/app/BrandCampaignDetailView";
import { SavedCampaignDetail } from "@/components/app/SavedCampaignDetail";

export const metadata = { title: "Campaign Detail · Brand Hub | Onset" };

// Saved briefs have UUID ids; the sample campaigns use readable ids.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function BrandCampaignDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return UUID.test(id) ? (
    <SavedCampaignDetail id={id} />
  ) : (
    <BrandCampaignDetailView campaignId={id} />
  );
}
