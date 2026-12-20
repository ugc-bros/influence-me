"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Copy, RefreshCw } from "lucide-react";
import { campaignWorkspace, useAccount, type Account } from "@/lib/use-account";
import {
  getProfile, listAssignments, getHistory, type Assignment, type Delivery, type Profile,
} from "@/lib/deliverables";
import { SubmissionHistory } from "./SubmissionHistory";

type Data = { profile: Profile; jobs: Assignment[]; history: Delivery[] };

export function AssignmentWorkspace({ id }: { id?: string }) {
  const account = useAccount();
  const [reload, setReload] = useState(0);
  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-9 space-y-6">
      <div className="flex gap-3 justify-between items-center">
        <Link className="inline-flex items-center gap-1 text-sm font-semibold text-action"
          href={id ? "/deliverables/workspace" : "/login"}>
          <ArrowLeft size={16} />{id ? "My assignments" : "My account"}
        </Link>
        {account.kind === "signed-in" && (
          <button className="inline-flex items-center gap-2 text-sm text-ink-muted hover:text-action"
            onClick={() => setReload((value) => value + 1)}>
            <RefreshCw size={15} /> Refresh
          </button>
        )}
      </div>
      {account.kind === "loading" ? <p role="status">Checking session…</p>
        : account.kind === "error" ? <p role="alert">Unable to verify your session. Reload to retry.</p>
        : account.kind !== "signed-in" ? (
          <div className="card p-6 space-y-3">
            <h1 className="text-2xl font-bold">Private assignments</h1>
            <p>{account.kind === "demo" ? "Connect Amplify to work with another account." : "Sign in to see your own assignments."}</p>
            <Link href={account.kind === "demo" ? "/deliverables" : "/login"} className="btn btn-primary">
              {account.kind === "demo" ? "Try the sample reviewer" : "Sign in"}
            </Link>
          </div>
        ) : (
          <WorkspaceData key={JSON.stringify([account.id, id, reload])} account={account} id={id} />
        )}
    </div>
  );
}

function WorkspaceData({ account, id }: { account: Account; id?: string }) {
  const [data, setData] = useState<Data | "error" | null>(null);
  useEffect(() => {
    let active = true;
    async function load() {
      const store = campaignWorkspace(account);
      if (store.kind !== "amplify") return;
      const [profile, jobs] = await Promise.all([getProfile(store), listAssignments(store, id)]);
      const history = id && jobs.length ? await getHistory(store, id) : [];
      if (active) setData({ profile, jobs, history });
    }
    load().catch(() => { if (active) setData("error"); });
    return () => { active = false; };
  }, [account, id]);

  if (!data) return <p role="status">Loading assignments…</p>;
  if (data === "error") return <p role="alert">Could not load your profile or assignments. Use Refresh to retry.</p>;
  const { profile, jobs, history } = data;
  const isBrand = profile.role === "brand";
  if (!id) return (
    <>
      <h1 className="font-display text-3xl font-extrabold">My assignments</h1>
      {profile.creator_code ? <CreatorCode code={profile.creator_code} /> : (
        <Link href="/brand/campaigns" className="btn btn-primary">Assign from My campaigns</Link>
      )}
      {jobs.length === 0 ? (
        <p className="card p-7 text-sm text-ink-muted">
          {isBrand ? "Open a saved campaign to share a brief with a creator." : "No assignments yet. Share your code with the brand, then refresh."}
        </p>
      ) : (
        <ul className="grid sm:grid-cols-2 gap-4">
          {jobs.map((job) => (
            <li key={job.id}>
              <Link href={`/deliverables/workspace/${job.id}`} className="card flex items-center gap-3 p-5 h-full hover:border-action">
                <div className="flex-1 [overflow-wrap:anywhere]">
                  <p className="text-xs text-action font-semibold">{job.creator_label}</p>
                  <h2 className="text-lg font-bold font-display">{job.brief_json.campaignTitle}</h2>
                </div>
                <ArrowRight size={18} className="text-action" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );

  const job = jobs[0];
  if (!job) return <p className="card p-6" role="status">Assignment unavailable.</p>;
  const brief = job.brief_json;
  return (
    <>
      <div className="[overflow-wrap:anywhere]">
        <p className="font-semibold text-action text-sm">{job.creator_label} · {isBrand ? "Brand review" : "Creator submission"}</p>
        <h1 className="font-display text-3xl font-extrabold mt-1">{brief.campaignTitle}</h1>
      </div>
      <div className="grid gap-5 lg:grid-cols-[1fr_2fr] items-start">
        <aside className="card p-5 text-sm space-y-4 [overflow-wrap:anywhere]">
          <h2 className="text-xl font-display font-bold">Shared brief</h2>
          {brief.goal && <p>{brief.goal}</p>}
          <p><strong>Target</strong> · {brief.targetDurationSec}s</p>
          <p><strong>Required mentions</strong><br />{brief.requiredMentions.join(" · ")}</p>
          <p><strong>Disclosure</strong> · {brief.requiredDisclosure}</p>
          <p><strong>Call to action</strong><br />{brief.cta}</p>
          <details>
            <summary className="cursor-pointer font-semibold text-action">Shot list</summary>
            <ol className="mt-2 pl-4 list-decimal space-y-1">{brief.shotList.map((shot, i) => <li key={i}>{shot}</li>)}</ol>
          </details>
          {isBrand && <Link href={`/brand/campaigns/${job.campaign_id}`} className="block text-action font-semibold">Open campaign →</Link>}
        </aside>
        <SubmissionHistory account={account} job={job} isBrand={isBrand} initial={history} />
      </div>
    </>
  );
}

function CreatorCode({ code }: { code: string }) {
  const [message, setMessage] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setMessage("Copied");
    } catch {
      setMessage("Select the code to copy it manually.");
    }
  }
  return (
    <div className="card p-5 space-y-3">
      <h2 className="font-bold text-lg">Your creator code</h2>
      <p className="text-sm text-ink-muted">Share this code with a brand to receive a brief.</p>
      <div className="flex flex-wrap gap-3 items-center">
        <code className="text-sm bg-canvas px-3 py-2 select-all break-all">{code}</code>
        <button className="btn btn-secondary" onClick={copy}><Copy size={15} />Copy code</button>
        <span role="status" className="text-xs">{message}</span>
      </div>
    </div>
  );
}
