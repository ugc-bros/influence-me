import { generateText } from "ai";
import { NextResponse } from "next/server";
import { getBedrockModel, getBedrockModelId } from "@/lib/aws-bedrock";
import type { DeliverableReviewResult } from "@/lib/domain";
import { evaluateDeterministic, type ReviewInput } from "@/lib/review-simulator";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<ReviewInput>;
    const input: ReviewInput = {
      brandName: (body.brandName ?? "Parlate").trim(),
      requiredMentions: Array.isArray(body.requiredMentions)
        ? body.requiredMentions.filter((item) => typeof item === "string")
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
- Creator reports disclosure overlay: ${input.hasDisclosureOverlay}
- Creator reports face on camera: ${input.hasFaceOnCamera}
- Creator reports clear audio: ${input.audioClear}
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
      transcript: input.transcript,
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
