"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useAccount } from "@/lib/use-account";
import { AccountLink } from "./AccountLink";
import { CardSteps } from "./CardSteps";
import { loadProfile, type Loaded } from "./profile";

function Notice({ title, back, children }: { title: string; back?: boolean; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-xl space-y-4 px-4 py-14 sm:px-6">
      {back && <AccountLink />}
      <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
      {children}
    </div>
  );
}

const Loading = () => <Notice title="Creator profile"><p role="status" className="text-ink-muted">Loading your profile...</p></Notice>;

export function CreatorProfile() {
  const account = useAccount();
  if (account.kind === "signed-in") return <SavedProfile key={account.id} />;
  if (account.kind === "loading") return <Loading />;
  if (account.kind === "error") {
    return <Notice back title="Creator profile"><p role="alert" className="text-error">Unable to check your session. Reload to try again.</p></Notice>;
  }
  if (account.kind === "demo") {
    return (
      <Notice back title="Creator profile">
        <p className="text-ink-muted">Creator accounts are not available in this demo.</p>
        <Link href="/demo/creator" className="btn btn-accent">Try the creator demo</Link>
      </Notice>
    );
  }
  return (
    <Notice title="Create your creator profile">
      <p className="text-ink-muted">Sign in to build the card brands will see.</p>
      <Link href="/login" className="btn btn-accent">Sign in</Link>
    </Notice>
  );
}

function SavedProfile() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    loadProfile().catch(() => ({ code: "internal" })).then((result) => { if (current) setLoaded(result); });
    return () => { current = false; };
  }, [attempt]);

  if (!loaded) return <Loading />;
  if (loaded.code === undefined) {
    // Steps slide in from the side. Clipping keeps a phone from scrolling sideways meanwhile.
    return <div className="overflow-x-clip"><CardSteps initial={loaded.saved} niches={loaded.niches} /></div>;
  }
  // The site asks for the terms in a dialog of its own, and reloads the page once they are accepted.
  if (loaded.code === "terms_pending") {
    return <Notice title="Creator profile"><p className="text-ink-muted">Accept the terms of service to continue.</p></Notice>;
  }
  return (
    <Notice back title="Creator profile">
      <p role="alert" className="text-error">We could not load your profile.</p>
      <button type="button" onClick={() => { setLoaded(null); setAttempt(attempt + 1); }} className="btn btn-secondary">Try again</button>
    </Notice>
  );
}
