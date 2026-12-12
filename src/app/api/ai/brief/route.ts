import { generateText } from "ai";
import { NextResponse } from "next/server";
import { userDatabase } from "../../storage/storage";
import { getBedrockModel, getBedrockModelId } from "@/lib/aws-bedrock";
import type { CampaignFormat, CreatorTier, GeneratedBrief } from "@/lib/domain";

async function allowedBriefModel(request: Request) {
  const ids = process.env.ONSET_BRIEF_BRAND_IDS?.split(",").map((s) => s.trim()).filter(Boolean);
  if (!ids?.length || !process.env.AMPLIFY_BACKEND_URL?.startsWith("https://") ||
    !request.headers.get("authorization")) return null;
  const db = userDatabase(request);
  const { data, error } = await db.from("profiles").select("id").eq("role", "brand").single();
  if (error || !data || !ids.includes(data.id)) return null;
  return getBedrockModel();
}

function isSafePublicUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host.endsWith(".local") ||
      host.startsWith("127.") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host === "169.254.169.254" ||
      host === "::1"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function fetchPublicMetadata(url: URL): Promise<{
  title: string;
  description: string;
}> {
  try {
    // Only fetch from explicitly trusted product sites in the public preview.
    const origins = process.env.ONSET_PRODUCT_ORIGINS?.split(",").map((s) => s.trim());
    if (url.protocol !== "https:" || url.username || url.password || !origins?.includes(url.origin)) {
      return { title: "", description: "" };
    }
    const res = await fetch(url.toString(), {
      signal: AbortSignal.timeout(3500),
      redirect: "error",
      headers: { "user-agent": "OnsetBot/1.0 (+https://github.com/ugc-bros/influence-me)" },
    });
    if (!res.ok) return { title: "", description: "" };
    const html = (await res.text()).slice(0, 20_000);
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const descMatch =
      html.match(
        /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i,
      ) ??
      html.match(
        /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i,
      );
    return {
      title: (titleMatch?.[1] ?? "").replace(/\s+/g, " ").trim().slice(0, 120),
      description: (descMatch?.[1] ?? "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 260),
    };
  } catch {
    return { title: "", description: "" };
  }
}

function buildFallbackBrief(input: {
  brandName: string;
  productUrl: string;
  metaTitle: string;
  metaDescription: string;
  format: CampaignFormat;
  tier: CreatorTier;
  goal: string;
  videoCount: number;
}): GeneratedBrief {
  const cleanBrand =
    input.brandName ||
    input.metaTitle.split(/[|\-\u2013\u2014·]/)[0]?.trim() ||
    new URL(
      input.productUrl.startsWith("http")
        ? input.productUrl
        : `https://${input.productUrl}`,
    ).hostname
      .replace(/^www\./, "")
      .split(".")[0]
      .replace(/^./, (c) => c.toUpperCase());

  const valueProp =
    input.metaDescription ||
    `Helps everyday mobile users save hours each week with ${cleanBrand}'s streamlined workflow.`;

  return {
    brandName: cleanBrand,
    category: "Consumer App / SaaS",
    targetAudience:
      "Mobile-first 22–35 year olds in North America & LatAm looking for faster daily workflows",
    valueProp,
    campaignTitle:
      input.format === "canvas"
        ? `${cleanBrand} · 30-Day Canvas Organic Growth Sprint`
        : `${cleanBrand} · High-Converting UGC Hook Test (${input.videoCount} ${input.videoCount === 1 ? "Video" : "Videos"})`,
    format: input.format,
    recommendedTier: input.tier,
    targetDurationSec: 35,
    requiredMentions: [cleanBrand, "free trial or link in bio"],
    requiredDisclosure: "#Ad",
    cta: `Try ${cleanBrand} free today. Link in bio.`,
    hooks: [
      {
        angle: "Pain → Instant Relief",
        script: `"This used to take me 30 minutes every night. Watch how I do it in 10 seconds with ${cleanBrand} on my phone."`,
      },
      {
        angle: "POV Screen + Face Walkthrough",
        script: `"POV: You just found the one app nobody talks about yet. Watch what happens when I open ${cleanBrand}..."`,
      },
      {
        angle: "Skeptic Turned Believer",
        script: `"I honestly thought ${cleanBrand} was overhyped until I tested it for 3 days straight. Here are the real numbers."`,
      },
    ],
    shotList: [
      "0–3s: Face to camera with bold visual hook + on-screen caption",
      "3–15s: Live screen recording or hands-on demo of the core feature",
      "15–28s: Real result / before-and-after proof moment",
      `28–35s: Clear spoken CTA mentioning "${cleanBrand}" + visible #Ad disclosure`,
    ],
    dosAndDonts: {
      dos: [
        "Shoot vertical 9:16 in natural light with crisp audio",
        `Mention "${cleanBrand}" clearly within the first 12 seconds`,
        "Display #Ad (or #Publicidad for Spanish) visibly on screen",
      ],
      donts: [
        "No AI-generated avatars or synthetic cloned voices (100% real creator footage)",
        "No copyrighted trending audio tracks for paid-ad deliverables",
        "No unverified medical or guaranteed-income claims",
      ],
    },
    source: "demo-simulator",
  };
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      productUrl?: string;
      brandName?: string;
      format?: CampaignFormat;
      tier?: CreatorTier;
      goal?: string;
      videoCount?: number;
    };

    const rawUrl = (body.productUrl ?? "").trim();
    const parsedUrl = isSafePublicUrl(rawUrl || "https://parlate.app");
    if (!parsedUrl) {
      return NextResponse.json(
        { error: "Please provide a valid public https:// product URL." },
        { status: 400 },
      );
    }

    const format: CampaignFormat =
      body.format === "canvas" ? "canvas" : "classic_ugc";
    const tier: CreatorTier =
      body.tier === "bronze" || body.tier === "gold" ? body.tier : "silver";
    const goal = (body.goal ?? "Acquire new users with authentic UGC").trim();
    const brandName = (body.brandName ?? "").trim();

    const count = body.videoCount ?? 4;
    const videoCount = Number.isInteger(count) && count >= 1 && count <= 12 ? count : 4;
    const meta = parsedUrl.hostname.endsWith(".example")
      ? { title: "", description: "" }
      : await fetchPublicMetadata(parsedUrl);
    const model = parsedUrl.hostname.endsWith(".example") ? null : await allowedBriefModel(request);

    if (!model) {
      return NextResponse.json(
        buildFallbackBrief({
          brandName,
          productUrl: parsedUrl.toString(),
          metaTitle: meta.title,
          metaDescription: meta.description,
          format,
          tier,
          goal,
          videoCount,
        }),
      );
    }

    const { text } = await generateText({
      model,
      maxOutputTokens: 1200,
      maxRetries: 0,
      temperature: 0.4,
      instructions:
        "You are a senior UGC creative strategist at Onset. Use short sentences without em dashes. Return ONLY valid JSON (no markdown code fences) matching the exact schema requested.",
      prompt: `Generate a structured UGC campaign brief in English for:
- URL: ${parsedUrl.toString()}
- Provided Brand Name: ${brandName || "(infer from URL/title)"}
- Page Title: ${meta.title || "N/A"}
- Page Description: ${meta.description || "N/A"}
- Format: ${format} ("classic_ugc" = paid per video; "canvas" = 30 videos/mo on creator account + view bonus)
- Video count: ${format === "canvas" ? 30 : videoCount}
- Creator Tier: ${tier}
- Goal: ${goal}

Return JSON with keys:
{
  "brandName": string,
  "category": string,
  "targetAudience": string,
  "valueProp": string,
  "campaignTitle": string,
  "format": "${format}",
  "recommendedTier": "${tier}",
  "targetDurationSec": number (25-45),
  "requiredMentions": string[] (2-3 items),
  "requiredDisclosure": "#Ad",
  "cta": string,
  "hooks": [{"angle": string, "script": string}] (3 items),
  "shotList": string[] (4 items),
  "dosAndDonts": {"dos": string[] (3 items), "donts": string[] (3 items)}
}`,
    });

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return NextResponse.json({ error: "Bedrock did not return a valid brief." }, { status: 502 });
    }

    const parsed = JSON.parse(jsonMatch[0]) as Omit<
      GeneratedBrief,
      "source" | "modelId"
    >;
    const brief: GeneratedBrief = {
      ...parsed,
      format,
      recommendedTier: tier,
      source: "amazon-bedrock",
      modelId: getBedrockModelId(),
    };

    return NextResponse.json(brief);
  } catch {
    return NextResponse.json(
      { error: "Unable to generate brief right now. Please try again." },
      { status: 500 },
    );
  }
}
