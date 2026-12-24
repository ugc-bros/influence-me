"use client";

import { useEffect, useState } from "react";
import { getAmplifyBrowserClient } from "@/lib/amplify-client";

const providers = [["google", "Google"], ["apple", "Apple"]] as const;
const resendSeconds = 60;
const field = "w-full rounded-md border border-line bg-surface px-3 py-2 text-sm";

function codeError(code?: string) {
  if (code === "INVALID_OTP") return "That code is not correct. Check it and try again.";
  if (code === "OTP_EXPIRED") return "That code has expired. Request a new one.";
  if (code === "TOO_MANY_ATTEMPTS") return "Too many attempts. Request a new code.";
  return "Sign-in failed. Please try again.";
}

export function SignInForm() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [wait, setWait] = useState(0);
  const [social, setSocial] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    // Only offer the providers this backend has credentials for.
    getAmplifyBrowserClient()?.auth.getMethods().then(({ data }) => {
      if (!current) return;
      setSocial(data?.social.map(({ id }) => id) ?? []);
      if (new URLSearchParams(window.location.search).has("error")) setError("Sign-in was not completed. Please try again.");
    }, () => {});
    return () => { current = false; };
  }, []);

  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function run(action: (auth: NonNullable<ReturnType<typeof getAmplifyBrowserClient>>["auth"]) => Promise<void>) {
    setError(null);
    const client = getAmplifyBrowserClient();
    if (!client) {
      setError(
        process.env.NODE_ENV === "production"
          ? "Sign-in is not available right now. Please try again later."
          : "The backend is not configured. Start it with `aws amplifygen3 local run`.",
      );
      return;
    }
    setBusy(true);
    try {
      await action(client.auth);
    } catch {
      setError("Could not reach the sign-in service. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const sendCode = () => run(async (auth) => {
    const { error } = await auth.emailOtp.sendVerificationOtp({ email });
    if (error) {
      setError("Could not send the code. Check your email and try again.");
      return;
    }
    setCode("");
    setSent(true);
    setWait(resendSeconds);
  });

  const verifyCode = () => run(async (auth) => {
    const { error } = await auth.signIn.emailOtp({ email, otp: code });
    if (error) setError(codeError(error.code));
  });

  const openProvider = (provider: string) => run(async (auth) => {
    const { data, error } = await auth.signIn.social({ provider, callbackURL: `${window.location.origin}/login` });
    if (error || !data.url) setError("Sign-in failed. Please try again.");
    else window.location.assign(data.url);
  });

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void (sent ? verifyCode() : sendCode()); }}>
      {error && <p role="alert" className="rounded-md bg-error-bg text-error px-3 py-2 text-sm">{error}</p>}
      {sent ? (
        <>
          <p role="status" className="text-sm text-ink-body">
            We sent a 6-digit code to <strong>{email}</strong>. It expires in 10 minutes.
          </p>
          <div className="space-y-1">
            <label htmlFor="code" className="text-xs font-semibold uppercase text-ink-muted">Code</label>
            <input key="code" id="code" type="text" required autoFocus inputMode="numeric" autoComplete="one-time-code"
              pattern="[0-9]{6}" maxLength={6} title="Six digits" value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className={field} />
          </div>
          <button type="submit" disabled={busy} className="btn btn-primary w-full">{busy ? "Please wait..." : "Sign in"}</button>
          <div className="flex justify-between gap-4 text-xs font-semibold text-action">
            <button type="button" disabled={busy} className="cursor-pointer hover:underline"
              onClick={() => { setSent(false); setError(null); }}>
              Use another email
            </button>
            <button type="button" disabled={busy || wait > 0} onClick={() => void sendCode()}
              className="cursor-pointer hover:underline disabled:cursor-default disabled:text-ink-muted disabled:no-underline">
              {wait ? `Send a new code in ${wait}s` : "Send a new code"}
            </button>
          </div>
        </>
      ) : (
        <>
          {providers.filter(([id]) => social.includes(id)).map(([id, name]) => (
            <button key={id} type="button" disabled={busy} onClick={() => void openProvider(id)} className="btn btn-secondary w-full">
              Continue with {name}
            </button>
          ))}
          <div className="space-y-1">
            <label htmlFor="email" className="text-xs font-semibold uppercase text-ink-muted">Email</label>
            <input key="email" id="email" type="email" required autoComplete="email" value={email}
              onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" className={field} />
          </div>
          <button type="submit" disabled={busy} className="btn btn-primary w-full">
            {busy ? "Please wait..." : "Email me a code"}
          </button>
          <p className="text-center text-xs text-ink-muted">New here? We create your account when you sign in.</p>
        </>
      )}
    </form>
  );
}
