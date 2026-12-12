import { CampaignLibrary } from "../CampaignLibrary";

export default async function SavedCampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CampaignLibrary id={id} />;
}
