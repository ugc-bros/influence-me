import { createClient } from "@aws-amplifygen3/backend-client-js";
import { z } from "zod";
import demoCreators from "./demo-creators.json" with { type: "json" };
import type { CreatorProfile } from "./domain";

const handlePattern = /^[a-z0-9_-]{3,32}$/;
const clip = z.object({
  brand: z.string(),
  product: z.string(),
  format: z.string(),
  sector: z.string(),
  views: z.string(),
  durationSec: z.number(),
  tone: z.string().regex(/^from-\[#[a-f0-9]{6}\] to-\[#[a-f0-9]{6}\]$/i).catch(""),
});

// Only these columns are needed by the public UI. Owner IDs never leave the database.
const row = z.object({
  handle: z.string().regex(handlePattern),
  display_name: z.string(),
  location: z.string(),
  age_range: z.string(),
  languages: z.array(z.string()),
  tier: z.enum(["bronze", "silver", "gold"]),
  tagline: z.string(),
  bio: z.string(),
  accent_color: z.string().regex(/^#[a-f0-9]{6}$/i).catch("#2948e8"),
  niches: z.array(z.string()),
  formats: z.array(z.string()),
  completed_jobs: z.number(),
  rating: z.number(),
  on_time_pct: z.number(),
  median_views: z.number(),
  ugc_rate_cents: z.number().int(),
  canvas_base_cents: z.number().int(),
  is_verified: z.boolean(),
  is_public: z.boolean(),
  featured_clips: z.array(clip),
});

function toProfile(value: z.infer<typeof row>): CreatorProfile {
  return {
    handle: value.handle,
    displayName: value.display_name,
    location: value.location,
    ageRange: value.age_range,
    languages: value.languages,
    tier: value.tier,
    tagline: value.tagline,
    bio: value.bio,
    accentColor: value.accent_color,
    niches: value.niches,
    formats: value.formats,
    completedJobs: value.completed_jobs,
    rating: value.rating,
    onTimePct: value.on_time_pct,
    medianViews: value.median_views,
    ugcRateUsd: value.ugc_rate_cents / 100,
    canvasBaseUsd: value.canvas_base_cents / 100,
    isVerified: value.is_verified,
    featuredClips: value.featured_clips,
  };
}

export type CatalogResult =
  | { source: "demo" | "amplify"; creators: CreatorProfile[] }
  | { source: "error" };

type Selection = { handle?: string; limit?: number };
type Backend = { url?: string; key?: string; fetch?: typeof fetch };

export async function readCreators(
  { handle, limit }: Selection = {},
  { url, key, fetch: request }: Backend = {
    url: process.env.AMPLIFY_BACKEND_URL,
    key: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
  },
): Promise<CatalogResult> {
  const source = url || key ? "amplify" : "demo";
  if (handle !== undefined && !handlePattern.test(handle)) {
    return { source, creators: [] };
  }

  let data: unknown = demoCreators;
  if (source === "amplify") {
    if (!url || !key) return { source: "error" };
    try {
      // Public catalog reads use a fresh anonymous client on the server.
      const client = createClient(url, key, {
        db: { timeout: 6000, retry: false },
        global: { fetch: request },
      });
      let query = client.from("creator_profiles")
        .select(Object.keys(row.shape).join(","))
        .eq("is_public", true)
        .order("handle");
      if (handle) query = query.eq("handle", handle);
      if (limit) query = query.limit(limit);
      const result = await query;
      if (result.error) return { source: "error" };
      data = result.data;
    } catch {
      return { source: "error" };
    }
  }

  const parsed = z.array(row).safeParse(data);
  if (!parsed.success) return { source: "error" };
  const visible = parsed.data.filter((c) => c.is_public && (!handle || c.handle === handle));
  return { source, creators: visible.slice(0, limit).map(toProfile) };
}
