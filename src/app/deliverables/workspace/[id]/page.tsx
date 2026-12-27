import { AssignmentWorkspace } from "@/components/app/workspace/AssignmentWorkspace";

export default async function AssignmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AssignmentWorkspace id={id} />;
}
