import { AssignmentWorkspace } from "../AssignmentWorkspace";

export default async function AssignmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AssignmentWorkspace id={id} />;
}
