import { z } from "zod";
import { serverData, serverDatabase } from "./api.ts";
import demoCreators from "./demo-creators.json" with { type: "json" };
import type { CreatorProfile } from "./domain";

const spanish = new Intl.Collator("es");
const byName = (a: { id: string; name: string }, b: { id: string; name: string }) =>
  spanish.compare(a.name, b.name) || (a.id < b.id ? -1 : 1);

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

// The public catalog reads active Creators and their portfolio server-side. It never opens
// the tables to anonymous browsers and never selects a storage key or a private column.
const liveCreatorRow = z.object({
  id: z.guid(),
  username: z.string().regex(handlePattern),
  display_name: z.string(),
  level: z.enum(["bronze", "silver", "gold"]),
  status: z.literal("active"),
  country: z.string().nullable(),
  state: z.string().nullable(),
  languages: z.array(z.string()),
  tagline: z.string().nullable(),
  bio: z.string().nullable(),
  accent_color: z.string().nullable(),
  creator_niches: z.array(z.object({
    niches: z.object({ id: z.guid(), key: z.string(), name: z.string(), is_active: z.boolean() }),
  })).nullable().transform((value) => value ?? []),
});

const liveVideoRow = z.object({
  id: z.guid(),
  creator_id: z.guid(),
  brand_name: z.string(),
  product_name: z.string(),
  format_id: z.guid(),
  sector_id: z.guid(),
  language: z.string(),
  source_url: z.string().nullable(),
  verification: z.enum(["verified", "declared"]),
  is_featured: z.boolean(),
  position: z.number().int(),
  created_at: z.string(),
});

const namedRow = z.object({ id: z.guid(), name: z.string() });

export type CatalogResult =
  | { source: "demo" | "amplify"; creators: CreatorProfile[] }
  | { source: "error" };

type Selection = { handle?: string; limit?: number };
// A server database client is injected by tests. Production uses the server's own.
type Backend = {
  url?: string;
  key?: string;
  database?: Pick<ReturnType<typeof serverDatabase>, "from">;
};

const configured = (backend: Backend) => Boolean(backend.database || backend.url || backend.key);

export async function readCreators(
  { handle, limit }: Selection = {},
  backend: Backend = {
    url: process.env.AMPLIFY_BACKEND_URL,
    key: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
  },
): Promise<CatalogResult> {
  const source = configured(backend) ? "amplify" : "demo";
  if (handle !== undefined && !handlePattern.test(handle)) {
    return { source, creators: [] };
  }

  if (source === "demo") {
    const parsed = z.array(row).safeParse(demoCreators);
    if (!parsed.success) return { source: "error" };
    const visible = parsed.data.filter((c) => c.is_public && (!handle || c.handle === handle));
    return { source, creators: visible.slice(0, limit).map(toProfile) };
  }

  if (!backend.database && (!backend.url || !backend.key)) return { source: "error" };
  try {
    const db = backend.database ?? serverDatabase();
    const creatorFields = "id,username,display_name,level,status,country,state,languages,tagline,bio,accent_color," +
      "creator_niches(niches(id,key,name,is_active))";
    let creatorQuery = db.from("creators").select(creatorFields)
      .eq("status", "active").order("username");
    if (handle) creatorQuery = creatorQuery.eq("username", handle);
    if (limit) creatorQuery = creatorQuery.limit(limit);
    const creatorsResult = await creatorQuery;
    if (creatorsResult.error) return { source: "error" };
    const creatorsParsed = z.array(liveCreatorRow).safeParse(creatorsResult.data);
    if (!creatorsParsed.success) return { source: "error" };
    if (!creatorsParsed.data.length) return { source, creators: [] };

    const ids = creatorsParsed.data.map((creator) => creator.id);
    const [videosResult, formatsResult, sectorsResult] = await Promise.all([
      db.from("portfolio_videos")
        .select("id,creator_id,brand_name,product_name,format_id,sector_id,language,source_url,verification,is_featured,position,created_at")
        .in("creator_id", ids).order("position").order("created_at").order("id"),
      db.from("formats").select("id,name"),
      db.from("sectors").select("id,name"),
    ]);
    if (videosResult.error || formatsResult.error || sectorsResult.error) return { source: "error" };
    const videosParsed = z.array(liveVideoRow).safeParse(videosResult.data);
    const formatsParsed = z.array(namedRow).safeParse(formatsResult.data);
    const sectorsParsed = z.array(namedRow).safeParse(sectorsResult.data);
    if (!videosParsed.success || !formatsParsed.success || !sectorsParsed.success) return { source: "error" };

    const formatNames = new Map(formatsParsed.data.map((format) => [format.id, format.name]));
    const sectorNames = new Map(sectorsParsed.data.map((sector) => [sector.id, sector.name]));
    const videos = [...videosParsed.data].sort((a, b) => a.position - b.position ||
      a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));

    const creators = creatorsParsed.data.map((creator): CreatorProfile => {
      const creatorVideos = videos.filter((video) => video.creator_id === creator.id);
      const niches = creator.creator_niches
        .map(({ niches: niche }) => niche).filter((niche) => niche.is_active)
        .map(({ id, key, name }) => ({ id, key, name })).sort(byName).map((niche) => niche.name);
      const formats = Array.from(new Set(creatorVideos.map((video) => formatNames.get(video.format_id) ?? "")
        .filter(Boolean))).sort((a, b) => a.localeCompare(b, "es"));
      return {
        handle: creator.username,
        displayName: creator.display_name,
        location: [creator.state, creator.country].filter(Boolean).join(", "),
        languages: creator.languages,
        tier: creator.level,
        tagline: creator.tagline ?? "",
        bio: creator.bio ?? "",
        accentColor: creator.accent_color && /^#[a-f0-9]{6}$/i.test(creator.accent_color)
          ? creator.accent_color : "#2948e8",
        niches,
        formats,
        isVerified: true,
        featuredClips: creatorVideos.map((video) => ({
          brand: video.brand_name,
          product: video.product_name,
          format: formatNames.get(video.format_id) ?? "",
          sector: sectorNames.get(video.sector_id) ?? "",
          language: video.language,
          verification: video.verification,
          isFeatured: video.is_featured,
          sourceUrl: video.source_url,
        })),
      };
    });
    return { source, creators };
  } catch {
    return { source: "error" };
  }
}

export type HandleAvailability = { source: "demo" | "amplify" | "error"; taken: boolean };

/** Whether a username belongs to any Creator, including the ones not yet public. */
export async function readHandleAvailability(
  handle: string,
  backend: Backend = {
    url: process.env.AMPLIFY_BACKEND_URL,
    key: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
  },
): Promise<HandleAvailability> {
  if (handle !== undefined && !handlePattern.test(handle)) return { source: "demo", taken: false };
  if (!configured(backend)) {
    const parsed = z.array(row).safeParse(demoCreators);
    if (!parsed.success) return { source: "error", taken: false };
    return { source: "demo", taken: parsed.data.some((creator) => creator.handle === handle) };
  }
  if (!backend.database && (!backend.url || !backend.key)) return { source: "error", taken: false };
  try {
    const db = backend.database ?? serverDatabase();
    const rows = serverData(await db.from("creators").select("username")
      .eq("username", handle).limit(1)) as { username: string }[];
    return { source: "amplify", taken: rows.length > 0 };
  } catch {
    return { source: "error", taken: false };
  }
}
