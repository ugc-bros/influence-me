"use client";

import { useEffect, useState } from "react";
import { getAmplifyBrowserClient } from "@/lib/amplify-client";

/** Asks a new account whether it is a brand or a creator. Shows nothing once it has a profile. */
export function ProfileSetup({ userId, email }: { userId: string; email: string }) {
  const [missing, setMissing] = useState(false);
  const [name, setName] = useState(email.split("@")[0]);
  const [role, setRole] = useState<"brand" | "creator">("brand");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    getAmplifyBrowserClient()?.from("profiles").select("id").eq("id", userId).maybeSingle()
      .then(({ data, error }) => { if (current && !error) setMissing(!data); });
    return () => { current = false; };
  }, [userId]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const client = getAmplifyBrowserClient();
    if (!client) return;
    setBusy(true);
    setError(null);
    const { error } = await client.from("profiles")
      .upsert({ id: userId, role, display_name: name.trim() || email.split("@")[0] }, { onConflict: "id" });
    if (error) setError("Your profile could not be saved. Please try again.");
    else setMissing(false);
    setBusy(false);
  }

  if (!missing) return null;
  return (
    <form onSubmit={save} className="space-y-4 rounded-md border border-line p-4">
      <h3 className="font-semibold text-ink">Complete your profile</h3>
      {error && <p role="alert" className="rounded-md bg-error-bg text-error px-3 py-2 text-sm">{error}</p>}
      <div className="space-y-1">
        <label htmlFor="display-name" className="text-xs font-semibold uppercase text-ink-muted">Display name</label>
        <input id="display-name" type="text" required value={name} onChange={(e) => setName(e.target.value)}
          className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        {(["brand", "creator"] as const).map((r) => (
          <button key={r} type="button" aria-pressed={role === r} onClick={() => setRole(r)}
            className={`rounded-md border px-3 py-2 text-xs font-semibold cursor-pointer ${
              role === r ? "border-action bg-action-tint text-action" : "border-line bg-surface text-ink-body"
            }`}>
            I am a {r === "brand" ? "Brand" : "UGC Creator"}
          </button>
        ))}
      </div>
      <button type="submit" disabled={busy} className="btn btn-primary w-full">{busy ? "Please wait..." : "Save profile"}</button>
    </form>
  );
}
