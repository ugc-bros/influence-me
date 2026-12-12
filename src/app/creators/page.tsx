import { connection } from "next/server";
import { CatalogRetry } from "@/components/CatalogRetry";
import { readCreators } from "@/lib/creator-catalog";
import { CreatorCatalog } from "./CreatorCatalog";

export default async function CreatorsCatalogPage() {
  await connection();
  const catalog = await readCreators();
  if (catalog.source === "error") return <CatalogRetry />;
  return <CreatorCatalog creators={catalog.creators} source={catalog.source} />;
}
