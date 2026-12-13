"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, FolderOpen, Plus, LockKeyhole } from "lucide-react";
import { CampaignBrief } from "@/components/CampaignBrief";
import { TierBadge } from "@/components/UiBadges";
import { listCampaigns, readCampaign, type Campaign, type CampaignSummary } from "@/lib/campaigns";
import { useAccount, campaignWorkspace, type Account } from "@/lib/use-account";
import { AssignCreator } from "./AssignCreator";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const date = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });

export function CampaignLibrary({ id }: { id?: string }) {
  const account = useAccount();
  const [attempt, setAttempt] = useState(0);
  const identity = account.kind === "signed-in" ? account.id : account.kind;

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-10 space-y-7">
      <Link href={id ? "/brand/campaigns" : "/brand"} className="inline-flex items-center gap-2 text-action text-sm font-semibold">
        <ArrowLeft className="h-4 w-4" /> {id ? "My campaigns" : "Brand Studio"}
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-ink">{id ? "Campaign brief" : "My campaigns"}</h1>
          {account.kind === "demo" && (
            <p className="mt-2 text-sm text-ink-muted">Demo · Saved on this browser and visible to anyone who uses it.</p>
          )}
          {account.kind === "signed-in" && (
            <p className="mt-2 text-sm text-ink-muted flex items-center gap-1.5">
              <LockKeyhole className="h-4 w-4" /> Only assigned creators can see shared briefs
            </p>
          )}
        </div>
        <Link href="/brand" className="btn btn-primary"><Plus className="h-4 w-4" /> New campaign</Link>
      </div>
      {account.kind === "loading" ? <p role="status">Checking your session…</p>
        : account.kind === "error" ? <p role="alert">Unable to verify your session. Reload to try again.</p>
        : account.kind === "signed-out" ? (
          <div className="card p-8 text-center space-y-4">
            <p>Sign in to open your private campaigns.</p>
            <Link href="/login" className="btn btn-primary">Sign in</Link>
          </div>
        ) : (
          <SavedContent key={JSON.stringify([identity, id, attempt])} account={account} id={id}
            retry={() => setAttempt((value) => value + 1)} />
        )}
    </div>
  );
}

type Result = { list: CampaignSummary[] } | { campaign: Campaign | null } | { error: true };

function SavedContent({ account, id, retry }: { account: Account; id?: string; retry: () => void }) {
  const [result, setResult] = useState<Result | null>(null);
  useEffect(() => {
    let current = true;
    async function load() {
      try {
        const store = campaignWorkspace(account);
        const data = id
          ? { campaign: await readCampaign(store, id) }
          : { list: await listCampaigns(store) };
        if (current) setResult(data);
      } catch {
        if (current) setResult({ error: true });
      }
    }
    void load();
    return () => { current = false; };
  }, [account, id]);

  if (!result) return <p role="status">Loading campaigns…</p>;
  if ("error" in result) return (
    <div className="card p-6 space-y-3">
      <p role="alert">Could not read your saved campaigns.</p>
      <button className="btn btn-secondary" onClick={retry}>Try again</button>
    </div>
  );
  if ("campaign" in result) {
    const c = result.campaign;
    if (!c) return <p role="status" className="card p-6">Campaign unavailable.</p>;
    return (
      <div className="grid lg:grid-cols-[1fr_2fr] gap-5 items-start">
        <aside className="card p-5 space-y-4 text-sm [overflow-wrap:anywhere]">
          <p className="font-semibold">{c.brief_json.brandName}</p>
          <p className="text-ink-muted">{c.product_url}</p>
          {c.brief_json.goal && <p><strong>Goal</strong><br />{c.brief_json.goal}</p>}
          <p>{c.format === "canvas" ? "Canvas" : "Classic UGC"}
            {c.brief_json.videoCount && ` · ${c.brief_json.videoCount} ${c.brief_json.videoCount === 1 ? "video" : "videos"}`}
          </p>
          <p className="text-action font-semibold">{money.format(c.weekly_payout_cents / 100)} / week</p>
          <p className="text-ink-muted text-xs">Saved {date.format(new Date(c.created_at))} · {c.brief_json.category}</p>
          {account.kind === "signed-in" && <AssignCreator account={account} campaign={c} />}
        </aside>
        <CampaignBrief brief={c.brief_json} />
      </div>
    );
  }
  if (!result.list.length) return (
    <div className="card p-10 text-center space-y-3 border-dashed">
      <FolderOpen className="h-8 w-8 mx-auto text-action" />
      <h2 className="font-display font-bold text-xl">No saved campaigns yet</h2>
      <p className="text-sm text-ink-muted">Generate and save a brief in Brand Studio to see it here.</p>
    </div>
  );
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {result.list.map((c) => (
        <li key={c.id}>
          <Link href={`/brand/campaigns/${c.id}`} className="card flex flex-col p-5 gap-4 h-full hover:border-action focus-visible:outline-action">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <TierBadge tier={c.tier} />{date.format(new Date(c.created_at))}
            </div>
            <h2 className="font-display font-bold text-xl flex-1 [overflow-wrap:anywhere]">{c.title}</h2>
            <div className="flex items-center gap-2 text-sm text-ink-muted">
              {c.format === "canvas" ? "Canvas" : "Classic UGC"} · {money.format(c.weekly_payout_cents / 100)} / week
              <ArrowRight className="h-4 w-4 ml-auto text-action" />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
