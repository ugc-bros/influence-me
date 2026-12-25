import type { ReactNode } from "react";
import { AccountLink } from "./AccountLink";

/** A page that only says something. */
export function Notice({ title, back, children }: { title: string; back?: boolean; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-xl space-y-4 px-4 py-14 sm:px-6">
      {back && <AccountLink />}
      <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
      {children}
    </div>
  );
}
