import { LiveAssignmentPage } from "@/components/app/workspace/LiveAssignments";

export const metadata = { title: "Campaign Video · Creator | Onset" };

export default async function CreatorSubmissionAssignmentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <LiveAssignmentPage id={id} basePath="/app/creator/submissions" title="Campaign Videos" />
  );
}
