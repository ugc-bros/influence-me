"use client";

import { useState } from "react";
import Link from "next/link";
import { useAccount } from "@/lib/use-account";
import { ShieldCheck, LogOut, Sparkles, Video } from "lucide-react";
import { getAmplifyBrowserClient } from "@/lib/amplify-client";
import { AccountOptions } from "./AccountOptions";
import { SignInForm } from "./SignInForm";

export default function LoginPage() {
  const account = useAccount();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const signedIn = account.kind === "signed-in";
  const showDemo = !signedIn && account.kind !== "loading";
  const Heading = showDemo ? "h2" : "h1";

  async function handleSignOut() {
    const client = getAmplifyBrowserClient();
    if (!client) return;
    setBusy(true);
    setError(null);
    try {
      const { error } = await client.auth.signOut();
      if (error) setError("Could not confirm sign-out. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl px-4 sm:px-6 py-12 space-y-6">
      {/* 1-click Judge / Demo Access */}
      {showDemo && (
        <div className="rounded-xl p-5 bg-ink text-white space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-lime" />
            <h1 className="font-display text-lg font-bold">
              Explore Onset without an account
            </h1>
          </div>
          <p className="text-xs text-white/80 leading-relaxed">
            Compare two nine-second videos and see how a creator addresses brand feedback.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link href="/demo/brand" className="btn btn-accent min-h-9 px-3 py-1.5 text-xs">
              <Sparkles className="h-3.5 w-3.5" />
              Try as brand
            </Link>
            <Link
              href="/demo/creator"
              className="btn bg-lime text-ink hover:brightness-95 min-h-9 px-3 py-1.5 text-xs"
            >
              <Video className="h-3.5 w-3.5" />
              Try as creator
            </Link>
          </div>
        </div>
      )}

      <div className="card p-6 space-y-5">
        <div>
          <Heading className="font-display text-2xl font-extrabold text-ink">
            {signedIn ? "Your account" : "Sign in or create an account"}
          </Heading>
          <p className="text-xs text-ink-muted mt-0.5">
            Powered by AWS Amplify Gen 3 Better Auth + Row-Level Security
          </p>
        </div>

        {error && <p role="alert" className="rounded-md bg-error-bg text-error px-3 py-2 text-sm">{error}</p>}
        {account.kind === "loading" ? (
          <p className="text-sm text-ink-muted">Checking sign-in...</p>
        ) : account.kind === "error" ? (
          <p role="alert" className="text-error text-sm">Unable to check your session. Reload to try again.</p>
        ) : account.kind === "signed-in" ? (
          <div className="space-y-4">
            <p className="rounded-md bg-paid-bg text-paid px-3 py-2 text-sm font-medium">
              Signed in as <strong>{account.email ?? "member"}</strong>
            </p>
            <AccountOptions key={account.id} userId={account.id} />
            <button
              type="button"
              onClick={handleSignOut}
              disabled={busy}
              className="btn btn-secondary"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        ) : (
          <SignInForm />
        )}
      </div>
    </div>
  );
}
