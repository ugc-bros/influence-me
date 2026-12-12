import { NextResponse } from "next/server";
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
    };

    if (!input.transcript) {
      return NextResponse.json(
        { error: "Please provide a transcript for the review." },
        { status: 400 },
      );
    }

    // The public demo has no model credentials or billable path.
    return NextResponse.json(evaluateDeterministic(input));
  } catch {
    return NextResponse.json({ error: "Invalid review inputs." }, { status: 400 });
  }
}
