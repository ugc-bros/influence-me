"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Notice } from "@/components/Notice";
import { callApi } from "@/lib/api-client";
import type { Brand } from "@/lib/brand-form";
import { useAccount } from "@/lib/use-account";
import { Brands } from "./Brands";
import { rememberReferral } from "./referral";

const Loading = () => (
  <Notice title="Brand profile">
    <p role="status" className="text-ink-muted">
      Loading your brand...
    </p>
  </Notice>
);

export function BrandProfile({ referral }: { referral: string }) {
  const account = useAccount();

  useEffect(() => {
    if (referral) rememberReferral(referral);
  }, [referral]);

  if (account.kind === "signed-in") return <SavedBrands key={account.id} referral={referral} />;
  if (account.kind === "loading") return <Loading />;
  if (account.kind === "error") {
    return (
      <Notice back title="Brand profile">
        <p role="alert" className="text-error">
          Unable to check your session. Reload to try again.
        </p>
      </Notice>
    );
  }
  if (account.kind === "demo") {
    return (
      <Notice back title="Brand profile">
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

type Loaded = { brands: Brand[]; isCreator: boolean; code?: undefined } | { code: string };

async function loadBrands(): Promise<Loaded> {
  const [me, mine] = await Promise.all([
    callApi<{ is_creator: boolean }>("/api/v1/me"),
    callApi<{ brands: Brand[] }>("/api/v1/me/brands"),
  ]);
  if (!me.data) return { code: me.code };
  if (!mine.data) return { code: mine.code };
  return { brands: mine.data.brands, isCreator: me.data.is_creator };
}

function SavedBrands({ referral }: { referral: string }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    loadBrands()
      .catch(() => ({ code: "internal" }))
      .then((result) => {
        if (current) setLoaded(result);
      });
    return () => {
      current = false;
    };
  }, [attempt]);

  if (!loaded) return <Loading />;
  if (loaded.code === undefined) {
    return <Brands initial={loaded.brands} isCreator={loaded.isCreator} referral={referral} />;
  }
  // The site asks for the terms in a dialog of its own, and reloads the page once they are accepted.
  if (loaded.code === "terms_pending") {
    return (
      <Notice title="Brand profile">
        <p className="text-ink-muted">Accept the terms of service to continue.</p>
      </Notice>
    );
  }
  return (
    <Notice back title="Brand profile">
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
