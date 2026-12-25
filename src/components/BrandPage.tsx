"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { callApi } from "@/lib/api-client";
import type { Brand } from "@/lib/brand-form";
import { useAccount } from "@/lib/use-account";
import { Notice } from "./Notice";

export type Loaded<T> = { data: T; code?: undefined } | { data?: undefined; code: string };
type Props<T> = {
  title: string;
  /** Has to be the same function in every render. */
  load: () => Promise<Loaded<T>>;
  children: (data: T) => ReactNode;
};

export async function loadBrands(): Promise<Loaded<{ brands: Brand[]; isCreator: boolean }>> {
  const [me, mine] = await Promise.all([
    callApi<{ is_creator: boolean }>("/api/v1/me"),
    callApi<{ brands: Brand[] }>("/api/v1/me/brands"),
  ]);
  if (!me.data) return { code: me.code };
  if (!mine.data) return { code: mine.code };
  return { data: { brands: mine.data.brands, isCreator: me.data.is_creator } };
}

const Loading = ({ title }: { title: string }) => (
  <Notice title={title}>
    <p role="status" className="text-ink-muted">
      Loading your brand...
    </p>
  </Notice>
);

/** A page of a brand: it asks to sign in, loads what the page needs and says when it cannot. */
export function BrandPage<T>(props: Props<T>) {
  const { title } = props;
  const account = useAccount();

  if (account.kind === "signed-in") return <LoadedPage key={account.id} {...props} />;
  if (account.kind === "loading") return <Loading title={title} />;
  if (account.kind === "error") {
    return (
      <Notice back title={title}>
        <p role="alert" className="text-error">
          Unable to check your session. Reload to try again.
        </p>
      </Notice>
    );
  }
  if (account.kind === "demo") {
    return (
      <Notice back title={title}>
        <p className="text-ink-muted">Brand accounts are not available in this demo.</p>
        <Link href="/demo/brand" className="btn btn-accent">
          Try the brand demo
        </Link>
      </Notice>
    );
  }
  return (
    <Notice title="Create your brand">
      <p className="text-ink-muted">
        Sign in to create your brand, then open Brand profile from your account.
      </p>
      <Link href="/login" className="btn btn-accent">
        Sign in
      </Link>
    </Notice>
  );
}

function LoadedPage<T>({ title, load, children }: Props<T>) {
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    load()
      .catch(() => ({ code: "internal" }))
      .then((result) => {
        if (current) setLoaded(result);
      });
    return () => {
      current = false;
    };
  }, [load, attempt]);

  if (!loaded) return <Loading title={title} />;
  if (loaded.code === undefined) return children(loaded.data);
  // The site asks for the terms in a dialog of its own, and reloads the page once they are accepted.
  if (loaded.code === "terms_pending") {
    return (
      <Notice title={title}>
        <p className="text-ink-muted">Accept the terms of service to continue.</p>
      </Notice>
    );
  }
  return (
    <Notice back title={title}>
      <p role="alert" className="text-error">
        We could not load your brand.
      </p>
      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => {
          setLoaded(null);
          setAttempt(attempt + 1);
        }}
      >
        Try again
      </button>
    </Notice>
  );
}
