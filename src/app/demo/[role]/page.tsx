import { notFound } from "next/navigation";
import { ClipComparison } from "../ClipComparison";

export const metadata = {
  title: "Orbit Notes · Interactive review | Onset",
  description: "Compare two nine-second clips, find the changes and make a sample review decision.",
};

export function generateStaticParams() {
  return [{ role: "brand" }, { role: "creator" }];
}

export default async function DemoPage({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (role !== "brand" && role !== "creator") notFound();
  return <ClipComparison initialRole={role} />;
}
