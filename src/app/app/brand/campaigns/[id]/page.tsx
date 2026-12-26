import { BrandCampaignDetailView } from "@/components/app/BrandCampaignDetailView";

export const metadata = { title: "Campaign Detail · Brand Hub | Onset" };

export default async function BrandCampaignDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <BrandCampaignDetailView campaignId={id} />;
}
