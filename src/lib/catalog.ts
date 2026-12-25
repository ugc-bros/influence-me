import { route, serverData, serverDatabase } from "@/lib/api";

export type CatalogItem = { id: string; key: string; name: string };

type Named = { id: string; name: string };

const spanish = new Intl.Collator("es");

/** Alphabetical in Spanish. Sorted here because each database orders text in its own way. */
export const byName = (a: Named, b: Named) =>
  spanish.compare(a.name, b.name) || (a.id < b.id ? -1 : 1);

/** Answers the active options of a catalog. Public: the tables stay closed to signed-out browsers. */
export function catalogRoute(name: "niches" | "sectors" | "formats") {
  return route(async () => {
    const items = serverData(await serverDatabase().from(name).select("id,key,name").eq("is_active", true));
    return Response.json({ [name]: (items as CatalogItem[]).sort(byName) });
  });
}
