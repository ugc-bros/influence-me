import { callServer } from "./api";
import type { CatalogItem } from "./catalog";
import type { CreatorTier } from "./domain";

/** What a brand sees of a creator when choosing one. */
export type ListedCreator = {
  id: string;
  username: string;
  display_name: string;
  level: CreatorTier;
  niches: CatalogItem[];
  /** Whether the campaign of the request is already shared with them. */
  assigned: boolean;
};

/** With the code that lets a brand assign work, which must not leave the server. */
type Row = Omit<ListedCreator, "assigned"> & { creator_code: string };

/** The creators a brand can choose, 50 at most, or only the chosen one. */
export const listedCreators = (searched: string, chosen: string | null = null) =>
  callServer<Row>("listed_creators", { searched, chosen });
