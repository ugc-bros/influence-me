import { notFound } from "next/navigation";
import { CatalogRetry } from "@/components/CatalogRetry";
import { readCreators } from "@/lib/creator-catalog";
import { CreatorPortfolio } from "./CreatorPortfolio";

export default async function CreatorPublicPortfolioPage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  const catalog = await readCreators({ handle, limit: 1 });
  if (catalog.source === "error") return <CatalogRetry />;
  const [creator] = catalog.creators;
  if (!creator) notFound();

  return <CreatorPortfolio key={creator.handle} creator={creator} demo={catalog.source === "demo"} />;
}
