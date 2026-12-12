import type { ReactNode } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { TierBadge } from "@/components/UiBadges";
import type { GeneratedBrief } from "@/lib/domain";

export function CampaignBrief({ brief, children }: { brief: GeneratedBrief; children?: ReactNode }) {
  return (
    <div className="card p-5 sm:p-6 space-y-6 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-line">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-sm bg-lime px-2 py-0.5 text-[11px] font-semibold text-ink">
              {brief.source === "amazon-bedrock"
                ? `Amazon Bedrock (${brief.modelId})`
                : "Demo Simulator (Bedrock-ready)"}
            </span>
            <TierBadge tier={brief.recommendedTier} />
          </div>
          <h2 className="font-display text-2xl font-extrabold text-ink mt-2">
            {brief.campaignTitle}
          </h2>
          <p className="text-sm text-ink-muted mt-1">{brief.valueProp}</p>
        </div>
        {children}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 text-sm text-ink-body">
        <div>
          <h3 className="text-xs font-semibold text-ink-muted uppercase tracking-wide">Target audience</h3>
          <p>{brief.targetAudience}</p>
        </div>
        <div>
          <h3 className="text-xs font-semibold text-ink-muted uppercase tracking-wide">Required mentions</h3>
          <p>{brief.requiredMentions.join(" · ")}</p>
        </div>
      </div>

      {/* Mandatory Compliance Rubric (passed to AI Video Reviewer) */}
      <div className="grid sm:grid-cols-3 gap-3 text-xs">
        <div className="rounded-md bg-canvas border border-line p-3">
          <span className="text-ink-muted block">Target Duration</span>
          <span className="font-display font-bold text-base text-ink">
            ~{brief.targetDurationSec}s vertical 9:16
          </span>
        </div>
        <div className="rounded-md bg-canvas border border-line p-3">
          <span className="text-ink-muted block">Required Disclosure</span>
          <span className="font-display font-bold text-base text-ink">
            {brief.requiredDisclosure}
          </span>
        </div>
        <div className="rounded-md bg-canvas border border-line p-3">
          <span className="text-ink-muted block">Closing CTA</span>
          <span className="font-semibold text-ink">{brief.cta}</span>
        </div>
      </div>

      {/* 3 Hooks */}
      <div className="space-y-2.5">
        <h3 className="font-display font-bold text-base text-ink">
          {brief.hooks.length} Scroll-Stopping Hooks
        </h3>
        <div className="space-y-2">
          {brief.hooks.map((hook, idx) => (
            <div
              key={idx}
              className="rounded-md border border-line bg-canvas p-3.5"
            >
              <span className="text-xs font-semibold text-action">
                Hook {idx + 1} · {hook.angle}
              </span>
              <p className="text-sm text-ink mt-1 font-medium">
                {hook.script}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Shot list */}
      <div className="space-y-2">
        <h3 className="font-display font-bold text-base text-ink">
          Shot List
        </h3>
        <ol className="space-y-1.5 text-sm text-ink-body list-decimal list-inside">
          {brief.shotList.map((shot, idx) => (
            <li key={idx}>{shot}</li>
          ))}
        </ol>
      </div>

      {/* Do's and Don'ts */}
      <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-line text-xs">
        <div className="space-y-1.5">
          <span className="font-semibold text-paid flex items-center gap-1">
            <CheckCircle2 className="h-4 w-4" /> Mandatory Do&apos;s
          </span>
          <ul className="space-y-1 text-ink-body">
            {brief.dosAndDonts.dos.map((d, i) => (
              <li key={i}>• {d}</li>
            ))}
          </ul>
        </div>
        <div className="space-y-1.5">
          <span className="font-semibold text-error flex items-center gap-1">
            <XCircle className="h-4 w-4" /> Strict Don&apos;ts
          </span>
          <ul className="space-y-1 text-ink-body">
            {brief.dosAndDonts.donts.map((d, i) => (
              <li key={i}>• {d}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
