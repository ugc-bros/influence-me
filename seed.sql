-- Generated with pnpm seed:generate from src/lib/demo-creators.json
-- Apply with aws amplifygen3 local backend seed
insert into public.creator_profiles (handle, display_name, location, age_range, languages, tier, tagline, bio, accent_color, niches, formats, completed_jobs, rating, on_time_pct, median_views, ugc_rate_cents, canvas_base_cents, is_verified, is_public, featured_clips)
select handle, display_name, location, age_range, languages, tier, tagline, bio, accent_color, niches, formats, completed_jobs, rating, on_time_pct, median_views, ugc_rate_cents, canvas_base_cents, is_verified, is_public, featured_clips
from jsonb_populate_recordset(null::public.creator_profiles, '[
  {
    "handle": "daniela-ugc",
    "display_name": "Daniela R.",
    "location": "Mexico City, MX",
    "age_range": "25–30",
    "languages": [
      "ES",
      "EN"
    ],
    "tier": "silver",
    "tagline": "High-converting app demos & skincare hooks that feel 100% organic.",
    "bio": "Bilingual UGC creator focused on consumer apps, beauty, and food delivery. Known for crisp lighting, fast 72h turnarounds, and thumb-stopping first 3 seconds.",
    "accent_color": "#2948e8",
    "niches": [
      "Apps",
      "Beauty",
      "Food"
    ],
    "formats": [
      "App Walkthrough",
      "Hook Variants",
      "Testimonial",
      "Unboxing"
    ],
    "completed_jobs": 14,
    "rating": 4.92,
    "on_time_pct": 96,
    "median_views": 18400,
    "ugc_rate_cents": 6000,
    "canvas_base_cents": 50000,
    "is_verified": true,
    "is_public": true,
    "featured_clips": [
      {
        "tone": "from-[#dbe3f3] to-[#b9c7e6]",
        "brand": "Parlate",
        "views": "31.2k",
        "format": "App Walkthrough",
        "sector": "Apps",
        "product": "Voice AI Notes",
        "durationSec": 34
      },
      {
        "tone": "from-[#f6d5e3] to-[#eab8cd]",
        "brand": "Luma Glow",
        "views": "12.4k",
        "format": "Testimonial",
        "sector": "Beauty",
        "product": "SPF Serum",
        "durationSec": 28
      },
      {
        "tone": "from-[#efe2d0] to-[#ddc6a6]",
        "brand": "Nori Box",
        "views": "8.9k",
        "format": "Unboxing",
        "sector": "Food",
        "product": "Matcha Kit",
        "durationSec": 41
      }
    ]
  },
  {
    "handle": "mariana-fit",
    "display_name": "Mariana G.",
    "location": "Monterrey, MX",
    "age_range": "30–35",
    "languages": [
      "ES",
      "EN"
    ],
    "tier": "gold",
    "tagline": "Gold-tier Canvas specialist · 30+ verified brand campaigns, 100% on-time.",
    "bio": "Former product marketer turned full-time UGC & Canvas creator. Specializes in fitness apps, fintech, and home wellness with verified organic retention.",
    "accent_color": "#7d610b",
    "niches": [
      "Fitness",
      "Home",
      "Fintech"
    ],
    "formats": [
      "Canvas Daily",
      "Problem-Solution",
      "Tutorial",
      "Voiceover"
    ],
    "completed_jobs": 31,
    "rating": 5,
    "on_time_pct": 100,
    "median_views": 34500,
    "ugc_rate_cents": 11000,
    "canvas_base_cents": 80000,
    "is_verified": true,
    "is_public": true,
    "featured_clips": [
      {
        "tone": "from-[#dfeadb] to-[#bdd3b4]",
        "brand": "ScanFlash",
        "views": "48.7k",
        "format": "Problem-Solution",
        "sector": "Apps",
        "product": "Smart Study Scanner",
        "durationSec": 38
      },
      {
        "tone": "from-[#f6e2cc] to-[#e7c49e]",
        "brand": "Kora Fit",
        "views": "29.4k",
        "format": "Canvas Daily",
        "sector": "Fitness",
        "product": "Recovery Tracker",
        "durationSec": 31
      },
      {
        "tone": "from-[#e7dcf2] to-[#cbb7e4]",
        "brand": "Casa Verde",
        "views": "19.8k",
        "format": "Tutorial",
        "sector": "Home",
        "product": "Air Purifier",
        "durationSec": 45
      }
    ]
  },
  {
    "handle": "sofia-apps",
    "display_name": "Sofía M.",
    "location": "Guadalajara, MX",
    "age_range": "22–26",
    "languages": [
      "ES",
      "EN"
    ],
    "tier": "bronze",
    "tagline": "Gen-Z TikTok pacing for consumer apps, study tools, and daily essentials.",
    "bio": "Academy-certified UGC creator ready for rapid hook testing and high-volume Canvas accounts. Natural on-camera delivery in both Spanish and English.",
    "accent_color": "#8c5426",
    "niches": [
      "Apps",
      "Education",
      "Lifestyle"
    ],
    "formats": [
      "Green Screen",
      "App Walkthrough",
      "Trend Remix"
    ],
    "completed_jobs": 4,
    "rating": 4.85,
    "on_time_pct": 95,
    "median_views": 9200,
    "ugc_rate_cents": 3500,
    "canvas_base_cents": 30000,
    "is_verified": true,
    "is_public": true,
    "featured_clips": [
      {
        "tone": "from-[#e8edff] to-[#c7d3ff]",
        "brand": "Azierto",
        "views": "14.1k",
        "format": "Green Screen",
        "sector": "Education",
        "product": "Exam Prep App",
        "durationSec": 27
      },
      {
        "tone": "from-[#fef3c7] to-[#fde68a]",
        "brand": "Pulse Brew",
        "views": "7.6k",
        "format": "Trend Remix",
        "sector": "Lifestyle",
        "product": "Cold Brew Concentrate",
        "durationSec": 22
      },
      {
        "tone": "from-[#dcfce7] to-[#bbf7d0]",
        "brand": "Parlate",
        "views": "11.3k",
        "format": "App Walkthrough",
        "sector": "Apps",
        "product": "Dictation Workflow",
        "durationSec": 33
      }
    ]
  },
  {
    "handle": "valentina-tech",
    "display_name": "Valentina C.",
    "location": "Querétaro, MX",
    "age_range": "26–32",
    "languages": [
      "EN",
      "ES"
    ],
    "tier": "gold",
    "tagline": "SaaS, AI tools & productivity creator · clear demos that drive trials.",
    "bio": "Creates structured side-by-side comparisons and clear screen-plus-face walkthroughs for B2C and prosumer software teams across North America and LatAm.",
    "accent_color": "#1f36b5",
    "niches": [
      "SaaS",
      "Apps",
      "Productivity"
    ],
    "formats": [
      "Comparison",
      "App Walkthrough",
      "Hook Variants"
    ],
    "completed_jobs": 22,
    "rating": 4.96,
    "on_time_pct": 98,
    "median_views": 26800,
    "ugc_rate_cents": 11000,
    "canvas_base_cents": 80000,
    "is_verified": true,
    "is_public": true,
    "featured_clips": [
      {
        "tone": "from-[#dbeafe] to-[#bfdbfe]",
        "brand": "CloudFlow",
        "views": "41.5k",
        "format": "Comparison",
        "sector": "SaaS",
        "product": "AI Meeting Notes",
        "durationSec": 44
      },
      {
        "tone": "from-[#f3e8ff] to-[#e9d5ff]",
        "brand": "FocusPad",
        "views": "22.9k",
        "format": "Hook Variants",
        "sector": "Productivity",
        "product": "Habit Planner",
        "durationSec": 29
      },
      {
        "tone": "from-[#dcfce7] to-[#a7f3d0]",
        "brand": "ScanFlash",
        "views": "18.6k",
        "format": "App Walkthrough",
        "sector": "Apps",
        "product": "PDF Flashcards",
        "durationSec": 36
      }
    ]
  }
]'::jsonb)
on conflict (handle) do nothing;
