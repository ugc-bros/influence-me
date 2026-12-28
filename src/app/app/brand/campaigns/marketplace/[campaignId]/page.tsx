import { MarketCampaign } from "@/components/app/brand/MarketCampaign";

export const metadata = { title: "Campaign · Brand Hub | Onset" };

export default async function MarketCampaignPage({ params }: { params: Promise<{ campaignId: string }> }) {
  return <MarketCampaign id={(await params).campaignId} />;
}
