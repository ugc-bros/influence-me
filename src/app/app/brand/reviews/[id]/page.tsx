import { LiveAssignmentPage } from "@/components/app/workspace/LiveAssignments";

export const metadata = { title: "Review · Brand | Onset" };

export default async function BrandReviewAssignmentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <LiveAssignmentPage id={id} basePath="/app/brand/reviews" title="Content Reviews" />;
}
