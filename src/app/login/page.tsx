"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck, LogOut, Sparkles, Video } from "lucide-react";
import {
  getAmplifyBrowserClient,
  isAmplifyBackendConfigured,
} from "@/lib/amplify-client";

export default function LoginPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<"brand" | "creator">("brand");
  const [checking, setChecking] = useState(() => isAmplifyBackendConfigured());
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const backendReady = isAmplifyBackendConfigured();

  useEffect(() => {
    const client = getAmplifyBrowserClient();
    if (!client) return;
    client.auth
      .getSession()
      .then(({ data }) => {
        setSignedInEmail(data?.session?.user?.email ?? null);
      })
      .finally(() => setChecking(false));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    const client = getAmplifyBrowserClient();
    if (!client) {
      setError(
        "Amplify Gen 3 backend env vars are not attached in this preview. Use the 1-click Demo Mode buttons below, or start with `aws amplifygen3 local run`.",
      );
      return;
    }

    setBusy(true);
    try {
      if (mode === "signup") {
        const res = await client.auth.signUp.email({
          email,
          password,
          name: name || email.split("@")[0],
        });
        if (res.error) {
          setError(res.error.message ?? "Could not create account.");
          return;
        }
        const signInRes = await client.auth.signIn.email({ email, password });
        if (signInRes.error) {
          setError(signInRes.error.message ?? "Account created; sign-in failed.");
          return;
        }
        const { data: sessionData } = await client.auth.getSession();
        const uid = sessionData?.session?.user?.id;
        if (uid) {
          await client.from("profiles").upsert(
            { id: uid, role, display_name: name || email.split("@")[0] },
            { onConflict: "id" },
          );
        }
        setSignedInEmail(email);
        setMessage("Signed up and authenticated via AWS Amplify Gen 3 Better Auth.");
      } else {
        const res = await client.auth.signIn.email({ email, password });
        if (res.error) {
          setError(res.error.message ?? "Invalid email or password.");
          return;
        }
        setSignedInEmail(email);
        setMessage("Signed in via AWS Amplify Gen 3 Better Auth.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    const client = getAmplifyBrowserClient();
    if (!client) return;
    await client.auth.signOut();
    setSignedInEmail(null);
    setMessage("Signed out.");
  }

  return (
    <div className="mx-auto max-w-xl px-4 sm:px-6 py-12 space-y-6">
      {/* 1-click Judge / Demo Access */}
      <div className="card p-5 bg-ink text-white border-ink space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-lime" />
          <h1 className="font-display text-lg font-bold">
            Instant 1-Click Demo Access (No Account Needed)
          </h1>
        </div>
        <p className="text-xs text-white/80 leading-relaxed">
          Evaluating Influence.me for the AWS Amplify Your Ideas hackathon?
          Jump straight into any workflow with realistic preloaded data:
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Link href="/brand" className="btn btn-accent min-h-9 px-3 py-1.5 text-xs">
            <Sparkles className="h-3.5 w-3.5" />
            Demo as Brand (URL → Brief)
          </Link>
          <Link
            href="/deliverables"
            className="btn bg-lime text-ink hover:brightness-95 min-h-9 px-3 py-1.5 text-xs"
          >
            <Video className="h-3.5 w-3.5" />
            Demo AI Video Reviewer
          </Link>
        </div>
      </div>

      {/* Real AWS Amplify Gen 3 Better Auth Form */}
      <div className="card p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl font-extrabold text-ink">
              {mode === "signin" ? "Sign in" : "Create account"}
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Powered by AWS Amplify Gen 3 Better Auth + Row-Level Security
            </p>
          </div>
          <span
            className={`rounded-sm px-2 py-0.5 text-[11px] font-semibold ${
              backendReady
                ? "bg-paid-bg text-paid"
                : "bg-pending-bg text-pending"
            }`}
          >
            {backendReady ? "Backend connected" : "Demo mode"}
          </span>
        </div>

        {checking ? (
          <p className="text-sm text-ink-muted">Checking sign-in...</p>
        ) : signedInEmail ? (
          <div className="space-y-4">
            <p className="rounded-md bg-paid-bg text-paid px-3 py-2 text-sm font-medium">
              Signed in as <strong>{signedInEmail}</strong>
            </p>
            <div className="flex gap-2">
              <Link href="/brand" className="btn btn-accent flex-1">
                Go to Brand Studio
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="btn btn-secondary"
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "signup" && (
              <>
                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase text-ink-muted">
                    Display Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(["brand", "creator"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRole(r)}
                      className={`rounded-md border px-3 py-2 text-xs font-semibold cursor-pointer ${
                        role === r
                          ? "border-action bg-action-tint text-action"
                          : "border-line bg-surface text-ink-body"
                      }`}
                    >
                      I am a {r === "brand" ? "Brand" : "UGC Creator"}
                    </button>
                  ))}
                </div>
              </>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase text-ink-muted">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase text-ink-muted">
                Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm"
              />
            </div>

            {error && (
              <p className="rounded-md bg-error-bg text-error px-3 py-2 text-xs font-medium">
                {error}
              </p>
            )}
            {message && (
              <p className="rounded-md bg-paid-bg text-paid px-3 py-2 text-xs font-medium">
                {message}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="btn btn-primary w-full"
            >
              {busy
                ? "Please wait..."
                : mode === "signin"
                  ? "Sign in with Amplify Auth"
                  : "Create Amplify Account"}
            </button>

            <button
              type="button"
              onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
              className="w-full text-center text-xs font-semibold text-action hover:underline cursor-pointer"
            >
              {mode === "signin"
                ? "Need an account? Create one"
                : "Already have an account? Sign in"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
