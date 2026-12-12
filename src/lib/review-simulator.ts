import type { DeliverableReviewResult } from "./domain";

export interface ReviewInput {
  brandName: string;
  requiredMentions: string[];
  requiredDisclosure: string;
  cta: string;
  targetDurationSec: number;
  deliverableTitle: string;
  durationSec: number;
  transcript: string;
  hasDisclosureOverlay: boolean;
  hasFaceOnCamera: boolean;
  audioClear: boolean;
  s3Key?: string;
}

export function evaluateDeterministic(input: ReviewInput): DeliverableReviewResult {
  const lower = input.transcript.toLowerCase();
  const contains = (phrase: string) => {
    const term = phrase.trim().toLowerCase();
    if (!term) return false;
    const pieces = lower.split(term);
    return pieces.some((part, index) => index > 0
      && !/[\p{L}\p{N}]/u.test(pieces[index - 1].slice(-1))
      && !/^[\p{L}\p{N}]/u.test(part));
  };
  const required = [...new Set([input.brandName, ...input.requiredMentions].filter(Boolean))];
  const missing = required.filter((phrase) => !phrase.split(/\s+or\s+/i).some(contains));
  const brandMentioned = missing.length === 0;
  const disclosureOk = input.hasDisclosureOverlay || contains(input.requiredDisclosure);
  const words = (value: string) => value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const spoken = new Set(words(lower));
  const expected = words(input.cta);
  const ctaOk = expected.length > 0 && expected.every((word) => spoken.has(word));
  const durationOk =
    input.durationSec >= Math.max(12, input.targetDurationSec - 15) &&
    input.durationSec <= input.targetDurationSec + 20;

  const checks = [
    {
      id: "brand_mention",
      label: "Required mentions",
      passed: brandMentioned,
      evidence: brandMentioned
        ? `Found the required mentions in the transcript.`
        : `Missing from the transcript: ${missing.join(", ")}.`,
    },
    {
      id: "disclosure",
      label: `Paid disclosure (${input.requiredDisclosure})`,
      passed: disclosureOk,
      evidence: disclosureOk
        ? "The transcript includes the disclosure or the creator reported an overlay."
        : `Missing required "${input.requiredDisclosure}" overlay. Required before release.`,
    },
    {
      id: "cta",
      label: "Call-to-action clarity",
      passed: ctaOk,
      evidence: ctaOk
        ? `Transcript includes the words from "${input.cta}".`
        : `Some call-to-action words are missing. Expected: "${input.cta}".`,
    },
    {
      id: "duration",
      label: `Duration window (~${input.targetDurationSec}s)`,
      passed: durationOk,
      evidence: durationOk
        ? `Reported ${input.durationSec}s — within optimal short-form retention window.`
        : `Reported ${input.durationSec}s — outside target window (~${input.targetDurationSec}s).`,
    },
    {
      id: "authenticity",
      label: "Creator-reported face and audio",
      passed: input.hasFaceOnCamera && input.audioClear,
      evidence:
        input.hasFaceOnCamera && input.audioClear
          ? "The creator reports a face on camera and clear audio."
          : "Requires clear audio and real creator presence on camera per Influence.me policy.",
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const score = Math.round((passedCount / checks.length) * 100);
  const verdict = passedCount === checks.length ? "ai_approved" : "changes_requested";

  return {
    verdict,
    score,
    summary:
      verdict === "ai_approved"
        ? `All ${checks.length} automated checks passed. The brand makes the final decision.`
        : `${passedCount}/${checks.length} checks passed. Review the flagged items before deciding.`,
    checks,
    transcript: input.transcript,
    recommendedAction:
      verdict === "ai_approved"
        ? "Review the submission before approving."
        : "Explain which items need changes.",
    source: "demo-simulator",
  };
}
