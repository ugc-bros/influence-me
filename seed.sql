-- Sample public UGC creators for local development & demo catalog
-- Apply locally with: aws amplifygen3 local backend seed

insert into public.creator_profiles (
  handle, display_name, location, age_range, languages, tier,
  tagline, bio, accent_color, niches, formats,
  completed_jobs, rating, on_time_pct, median_views,
  ugc_rate_cents, canvas_base_cents, is_verified, is_public, featured_clips
) values
(
  'daniela-ugc',
  'Daniela R.',
  'Mexico City, MX',
  '25–30',
  array['ES', 'EN'],
  'silver',
  'High-converting app demos & skincare hooks that feel 100% organic.',
  'Bilingual UGC creator focused on consumer apps, beauty, and food delivery. Known for crisp lighting, fast 72h turnarounds, and thumb-stopping first 3 seconds.',
  '#2948e8',
  array['Apps', 'Beauty', 'Food'],
  array['App Walkthrough', 'Hook Variants', 'Testimonial', 'Unboxing'],
  14, 4.92, 96, 18400, 6000, 50000, true, true,
  '[
    {"brand":"Parlate","product":"Voice AI Notes","format":"App Walkthrough","sector":"Apps","views":"31.2k","durationSec":34,"tone":"from-[#dbe3f3] to-[#b9c7e6]"},
    {"brand":"Luma Glow","product":"SPF Serum","format":"Testimonial","sector":"Beauty","views":"12.4k","durationSec":28,"tone":"from-[#f6d5e3] to-[#eab8cd]"},
    {"brand":"Nori Box","product":"Matcha Kit","format":"Unboxing","sector":"Food","views":"8.9k","durationSec":41,"tone":"from-[#efe2d0] to-[#ddc6a6]"}
  ]'::jsonb
),
(
  'mariana-fit',
  'Mariana G.',
  'Monterrey, MX',
  '30–35',
  array['ES', 'EN'],
  'gold',
  'Gold-tier Canvas specialist · 30+ verified brand campaigns, 100% on-time.',
  'Former product marketer turned full-time UGC & Canvas creator. Specializes in fitness apps, fintech, and home wellness with verified organic retention.',
  '#7d610b',
  array['Fitness', 'Home', 'Fintech'],
  array['Canvas Daily', 'Problem-Solution', 'Tutorial', 'Voiceover'],
  31, 5.00, 100, 34500, 11000, 80000, true, true,
  '[
    {"brand":"ScanFlash","product":"Smart Study Scanner","format":"Problem-Solution","sector":"Apps","views":"48.7k","durationSec":38,"tone":"from-[#dfeadb] to-[#bdd3b4]"},
    {"brand":"Kora Fit","product":"Recovery Tracker","format":"Canvas Daily","sector":"Fitness","views":"29.4k","durationSec":31,"tone":"from-[#f6e2cc] to-[#e7c49e]"},
    {"brand":"Casa Verde","product":"Air Purifier","format":"Tutorial","sector":"Home","views":"19.8k","durationSec":45,"tone":"from-[#e7dcf2] to-[#cbb7e4]"}
  ]'::jsonb
),
(
  'sofia-apps',
  'Sofía M.',
  'Guadalajara, MX',
  '22–26',
  array['ES', 'EN'],
  'bronze',
  'Gen-Z TikTok pacing for consumer apps, study tools, and daily essentials.',
  'Academy-certified UGC creator ready for rapid hook testing and high-volume Canvas accounts. Natural on-camera delivery in both Spanish and English.',
  '#8c5426',
  array['Apps', 'Education', 'Lifestyle'],
  array['Green Screen', 'App Walkthrough', 'Trend Remix'],
  4, 4.85, 95, 9200, 3500, 30000, true, true,
  '[
    {"brand":"Azierto","product":"Exam Prep App","format":"Green Screen","sector":"Education","views":"14.1k","durationSec":27,"tone":"from-[#e8edff] to-[#c7d3ff]"},
    {"brand":"Pulse Brew","product":"Cold Brew Concentrate","format":"Trend Remix","sector":"Lifestyle","views":"7.6k","durationSec":22,"tone":"from-[#fef3c7] to-[#fde68a]"},
    {"brand":"Parlate","product":"Dictation Workflow","format":"App Walkthrough","sector":"Apps","views":"11.3k","durationSec":33,"tone":"from-[#dcfce7] to-[#bbf7d0]"}
  ]'::jsonb
),
(
  'valentina-tech',
  'Valentina C.',
  'Querétaro, MX',
  '26–32',
  array['EN', 'ES'],
  'gold',
  'SaaS, AI tools & productivity creator · clear demos that drive trials.',
  'Creates structured side-by-side comparisons and clear screen-plus-face walkthroughs for B2C and prosumer software teams across North America and LatAm.',
  '#1f36b5',
  array['SaaS', 'Apps', 'Productivity'],
  array['Comparison', 'App Walkthrough', 'Hook Variants'],
  22, 4.96, 98, 26800, 11000, 80000, true, true,
  '[
    {"brand":"CloudFlow","product":"AI Meeting Notes","format":"Comparison","sector":"SaaS","views":"41.5k","durationSec":44,"tone":"from-[#dbeafe] to-[#bfdbfe]"},
    {"brand":"FocusPad","product":"Habit Planner","format":"Hook Variants","sector":"Productivity","views":"22.9k","durationSec":29,"tone":"from-[#f3e8ff] to-[#e9d5ff]"},
    {"brand":"ScanFlash","product":"PDF Flashcards","format":"App Walkthrough","sector":"Apps","views":"18.6k","durationSec":36,"tone":"from-[#dcfce7] to-[#a7f3d0]"}
  ]'::jsonb
)
on conflict (handle) do nothing;
