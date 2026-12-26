import type { Metadata } from "next";
import { LoginFlow } from "./LoginFlow";

export const metadata: Metadata = {
  title: "Log in | Onset",
  description:
    "Log in to Onset with Apple, Google, or a 6-digit email code.",
};

type SearchValue = string | string[] | undefined;

function first(value: SearchValue): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function safeReturnUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) {
    return null;
  }
  return raw;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, SearchValue>>;
}) {
  const params = await searchParams;
  const returnTo = safeReturnUrl(first(params.next) ?? first(params.returnTo));
  const sessionEnded = first(params.session) === "ended";
  const initialError = first(params.error) ?? null;

  return (
    <LoginFlow
      returnTo={returnTo}
      sessionEnded={sessionEnded}
      initialError={initialError}
    />
  );
}
