import type { ReactNode } from "react";
import { MarketWorkspace } from "@/components/app/brand/MarketWorkspace";

// The list lives here so that it stays in place while the open campaign changes.
export default function MarketplaceLayout({ children }: { children: ReactNode }) {
  return <MarketWorkspace>{children}</MarketWorkspace>;
}
