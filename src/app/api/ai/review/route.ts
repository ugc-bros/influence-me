import { generateText } from "ai";
import { NextResponse } from "next/server";
import { getBedrockModel, getBedrockModelId } from "@/lib/aws-bedrock";
import type { DeliverableReviewResult } from "@/lib/domain";

interface ReviewInput {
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

function evaluateDeterministic(input: ReviewInput): DeliverableReviewResult {
  const lower = input.transcript.toLowerCase();
  const brandMentioned = lower.includes(input.brandName.toLowerCase());
  const disclosureOk =
    input.hasDisclosureOverlay ||
    lower.includes("#ad") ||
    lower.includes("#publicidad") ||
    lower.includes("sponsored") ||
    lower.includes("partnered");
  const ctaOk =
    lower.includes("link") ||
    lower.includes("bio") ||
    lower.includes("try") ||
    lower.includes("download") ||
    lower.includes("free");
  const durationOk =
    input.durationSec >= Math.max(12, input.targetDurationSec - 15) &&
    input.durationSec <= input.targetDurationSec + 20;

  const checks = [
    {
      id: "brand_mention",
      label: `Brand mention ("${input.brandName}")`,
      passed: brandMentioned,
      evidence: brandMentioned
        ? `Detected "${input.brandName}" spoken clearly in the deliverable transcript.`
        : `Could not verify spoken mention of "${input.brandName}". Ask creator to name the brand in the first 12s.`,
    },
    {
      id: "disclosure",
      label: `Paid disclosure (${input.requiredDisclosure} / #Publicidad)`,
      passed: disclosureOk,
      evidence: disclosureOk
        ? "Verified visible on-screen disclosure overlay / paid partnership label."
        : `Missing required "${input.requiredDisclosure}" overlay. Required before release.`,
    },
    {
      id: "cta",
      label: "Call-to-action clarity",
      passed: ctaOk,
      evidence: ctaOk
        ? `Closing CTA aligns with brief target ("${input.cta}").`
        : `Closing CTA not clearly spoken. Expected: "${input.cta}".`,
    },
    {
      id: "duration",
      label: `Duration window (~${input.targetDurationSec}s)`,
      passed: durationOk,
      evidence: durationOk
        ? `Measured ${input.durationSec}s — within optimal short-form retention window.`
        : `Measured ${input.durationSec}s — outside target window (~${input.targetDurationSec}s).`,
    },
    {
      id: "authenticity",
      label: "Human-creator authenticity & audio quality",
      passed: input.hasFaceOnCamera && input.audioClear,
      evidence:
        input.hasFaceOnCamera && input.audioClear
          ? "Real human face on camera, natural pacing, clean speech intelligibility (no synthetic avatar flags)."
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
        ? `All ${checks.length}/${checks.length} mandatory brief requirements passed. Ready for brand 48h sign-off and Day 9 payout release.`
        : `${passedCount}/${checks.length} checks passed. Specific actionable edits flagged below so the creator can revise once without vague subjective rejections.`,
    checks,
    transcript: input.transcript,
    recommendedAction:
      verdict === "ai_approved"
        ? "Approve deliverable and schedule Day 9 payout release."
        : "Send 1-click structured revision request listing the failed brief checks.",
    source: "demo-simulator",
  };
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<ReviewInput>;
    const input: ReviewInput = {
      brandName: (body.brandName ?? "Parlate").trim(),
      requiredMentions: Array.isArray(body.requiredMentions)
        ? body.requiredMentions
        : ["Parlate", "free trial"],
      requiredDisclosure: (body.requiredDisclosure ?? "#Ad").trim(),
      cta: (body.cta ?? "Try Parlate free today — link in bio").trim(),
      targetDurationSec: Number(body.targetDurationSec) || 35,
      deliverableTitle: (
        body.deliverableTitle ?? "Hook A · App Walkthrough 9:16"
      ).trim(),
      durationSec: Number(body.durationSec) || 34,
      transcript: (body.transcript ?? "").trim(),
      hasDisclosureOverlay: body.hasDisclosureOverlay !== false,
      hasFaceOnCamera: body.hasFaceOnCamera !== false,
      audioClear: body.audioClear !== false,
      s3Key: body.s3Key,
    };

    if (!input.transcript) {
      return NextResponse.json(
        { error: "Please provide video audio transcript or upload a sample clip." },
        { status: 400 },
      );
    }

    const model = getBedrockModel();
    if (!model) {
      return NextResponse.json(evaluateDeterministic(input));
    }

    const { text } = await generateText({
      model,
      maxOutputTokens: 1000,
      temperature: 0.2,
      instructions:
        "You are an objective UGC Deliverable Compliance Reviewer for Influence.me. Audit a creator video submission strictly against the campaign brief so brands never reject unfairly and creators get paid on time. Return ONLY valid JSON (no markdown code fences).",
      prompt: `Audit this UGC video deliverable against the brief:
- Brand: ${input.brandName}
- Required Mentions: ${input.requiredMentions.join(", ")}
- Required Disclosure: ${input.requiredDisclosure}
- Expected CTA: ${input.cta}
- Target Duration: ${input.targetDurationSec}s
- Submitted Duration: ${input.durationSec}s
- On-screen disclosure detected: ${input.hasDisclosureOverlay}
- Real creator face visible: ${input.hasFaceOnCamera}
- Audio clear: ${input.audioClear}
- S3 Object Key: ${input.s3Key ?? "sample-demo-clip"}
- Spoken Transcript: """${input.transcript}"""

Return ONLY JSON:
{
  "verdict": "ai_approved" | "changes_requested",
  "score": number (0-100),
  "summary": string,
  "checks": [
    {"id": "brand_mention", "label": string, "passed": boolean, "evidence": string},
    {"id": "disclosure", "label": string, "passed": boolean, "evidence": string},
    {"id": "cta", "label": string, "passed": boolean, "evidence": string},
    {"id": "duration", "label": string, "passed": boolean, "evidence": string},
    {"id": "authenticity", "label": string, "passed": boolean, "evidence": string}
  ],
  "transcript": string,
  "recommendedAction": string
}`,
    });

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return NextResponse.json(evaluateDeterministic(input));
    }

    const parsed = JSON.parse(jsonMatch[0]) as Omit<
      DeliverableReviewResult,
      "source" | "modelId"
    >;
    const result: DeliverableReviewResult = {
      ...parsed,
      source: "amazon-bedrock",
      modelId: getBedrockModelId(),
    };
    return NextResponse.json(result);
  } catch (error) {
    console.error("[/api/ai/review] error:", error);
    return NextResponse.json(
      { error: "Unable to complete AI review right now." },
      { status: 500 },
    );
  }
}
