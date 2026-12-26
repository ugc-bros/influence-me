import type { Metadata } from "next";
import { TermsFlow } from "./TermsFlow";

export const metadata: Metadata = {
  title: "Terms | Onset",
  description: "Review and accept the current Onset platform terms.",
};

type SearchValue = string | string[] | undefined;

function first(value: SearchValue): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function safeReturnUrl(raw: string | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) {
    return "/brand";
  }
  return raw;
}

export default async function TermsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, SearchValue>>;
}) {
  const params = await searchParams;
  const returnTo = safeReturnUrl(first(params.next) ?? first(params.returnTo));
  const requireAcceptance = first(params.accept) === "1";

  return (
    <TermsFlow
      returnTo={returnTo}
      requireAcceptance={requireAcceptance}
    />
  );
}
