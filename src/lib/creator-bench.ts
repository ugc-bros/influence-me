import demoCreators from "./demo-creators.json";

// The eight sample creators a brand sees: the four catalog creators plus four
// bench-only profiles. Shared by the brand onboarding bench and the Brand Hub.

// Square face crops of our four real portraits. A creator without one gets a
// monogram, so the bench never shows the same face under two names.
const CREATOR_FACES: Record<string, string> = {
  "daniela-ugc": "/creators/avatars/daniela.jpg",
  "mariana-fit": "/creators/avatars/mariana.jpg",
};

const MONOGRAM_TINTS = [
  "linear-gradient(135deg, #e9efff 0%, #d3defd 100%)",
  "linear-gradient(135deg, #f1ecff 0%, #ddd2ff 100%)",
  "linear-gradient(135deg, #e7f8f1 0%, #c9efdf 100%)",
  "linear-gradient(135deg, #fff3e6 0%, #ffe0bf 100%)",
] as const;

const REEL_PHOTOS = [
  "/creators/reel-productivity.jpg",
  "/creators/reel-skincare.jpg",
  "/creators/reel-fitness.jpg",
  "/demo/orbit-v2.jpg",
  "/demo/orbit-v1.jpg",
  "/creators/creator-hero-portrait.jpg",
] as const;

export interface BenchCreator {
  handle: string;
  name: string;
  location: string;
  tier: string;
  photo: string | null;
  tint: string;
  matchScore: number;
  viewsLabel: string;
  rateUsd: number;
  onTime: string;
  approvedPct: string;
  jobs: number;
  niches: string[];
  clips: {
    brand: string;
    format: string;
    views: string;
    durationSec: number;
    image: string;
  }[];
}

export const CREATOR_BENCH: BenchCreator[] = [
  ...demoCreators.map((c, idx) => ({
    handle: c.handle,
    name: c.display_name,
    location: c.location,
    tier: c.tier,
    photo: CREATOR_FACES[c.handle] ?? null,
    tint: MONOGRAM_TINTS[idx % MONOGRAM_TINTS.length],
    matchScore: 99 - idx * 1,
    viewsLabel: `${(c.median_views / 1000).toFixed(1)}K`,
    rateUsd: Math.round(c.ugc_rate_cents / 100),
    onTime: `${c.on_time_pct}%`,
    approvedPct: "100%",
    jobs: c.completed_jobs,
    niches: c.niches,
    clips: c.featured_clips.slice(0, 3).map((clip, clipIdx) => ({
      brand: clip.brand,
      format: clip.format,
      views: clip.views,
      durationSec: clip.durationSec,
      image: REEL_PHOTOS[(idx + clipIdx) % REEL_PHOTOS.length],
    })),
  })),
  {
    handle: "mateo-apps",
    name: "Mateo R.",
    location: "Bogotá, CO",
    tier: "gold",
    photo: null,
    tint: MONOGRAM_TINTS[0],
    matchScore: 95,
    viewsLabel: "29.6K",
    rateUsd: 85,
    onTime: "99%",
    approvedPct: "100%",
    jobs: 22,
    niches: ["Apps", "SaaS & Productivity", "Fintech"],
    clips: [
      {
        brand: "Orbit Notes",
        format: "App Walkthrough",
        views: "44.1K",
        durationSec: 32,
        image: "/demo/orbit-v2.jpg",
      },
      {
        brand: "Parlate",
        format: "Hook Variant",
        views: "26.8K",
        durationSec: 27,
        image: "/creators/reel-productivity.jpg",
      },
      {
        brand: "Kora Fit",
        format: "Daily Routine",
        views: "19.4K",
        durationSec: 36,
        image: "/creators/reel-fitness.jpg",
      },
    ],
  },
  {
    handle: "camila-glow",
    name: "Camila V.",
    location: "Mexico City, MX",
    tier: "silver",
    photo: "/creators/avatars/camila.jpg",
    tint: MONOGRAM_TINTS[1],
    matchScore: 94,
    viewsLabel: "24.2K",
    rateUsd: 70,
    onTime: "97%",
    approvedPct: "98%",
    jobs: 16,
    niches: ["Beauty & Skincare", "Home & Lifestyle", "Food & Drink"],
    clips: [
      {
        brand: "Luma Glow",
        format: "Testimonial",
        views: "38.5K",
        durationSec: 29,
        image: "/creators/reel-skincare.jpg",
      },
      {
        brand: "Casa Verde",
        format: "Unboxing",
        views: "22.1K",
        durationSec: 35,
        image: "/creators/creator-hero-portrait.jpg",
      },
      {
        brand: "Nori Box",
        format: "Tutorial",
        views: "17.9K",
        durationSec: 33,
        image: "/creators/reel-fitness.jpg",
      },
    ],
  },
  {
    handle: "diego-study",
    name: "Diego L.",
    location: "Guadalajara, MX",
    tier: "silver",
    photo: "/creators/avatars/diego.jpg",
    tint: MONOGRAM_TINTS[2],
    matchScore: 93,
    viewsLabel: "21.8K",
    rateUsd: 65,
    onTime: "98%",
    approvedPct: "100%",
    jobs: 19,
    niches: ["Education & Learning", "Apps", "SaaS & Productivity"],
    clips: [
      {
        brand: "ScanFlash",
        format: "Problem-Solution",
        views: "33.4K",
        durationSec: 31,
        image: "/creators/reel-productivity.jpg",
      },
      {
        brand: "Parlate",
        format: "Screen Demo",
        views: "24.7K",
        durationSec: 28,
        image: "/demo/orbit-v2.jpg",
      },
      {
        brand: "Orbit Notes",
        format: "Study Setup",
        views: "18.2K",
        durationSec: 34,
        image: "/demo/orbit-v1.jpg",
      },
    ],
  },
  {
    handle: "lucia-daily",
    name: "Lucía P.",
    location: "Monterrey, MX",
    tier: "gold",
    photo: null,
    tint: MONOGRAM_TINTS[3],
    matchScore: 92,
    viewsLabel: "36.4K",
    rateUsd: 95,
    onTime: "100%",
    approvedPct: "100%",
    jobs: 27,
    niches: ["Health & Fitness", "Food & Drink", "Apps"],
    clips: [
      {
        brand: "Kora Fit",
        format: "Canvas Daily",
        views: "52.1K",
        durationSec: 30,
        image: "/creators/reel-fitness.jpg",
      },
      {
        brand: "Nori Box",
        format: "Morning Routine",
        views: "29.0K",
        durationSec: 37,
        image: "/creators/creator-hero-portrait.jpg",
      },
      {
        brand: "Luma Glow",
        format: "Hook Test",
        views: "21.5K",
        durationSec: 25,
        image: "/creators/reel-skincare.jpg",
      },
    ],
  },
];
