-- Influence.me · UGC Marketplace & AI Deliverable Verification Schema
-- Designed for AWS Amplify Gen 3 managed PostgreSQL 17 with Row-Level Security (RLS).
-- Adapted from the core Influence.me domain model (public commercial open-core subset).

-- 1. User profiles (created once on first sign-in; mirrors auth."user")
create table public.profiles (
  id text primary key default auth.uid() references auth."user"(id) on delete cascade,
  role text not null check (role in ('brand', 'creator')),
  display_name text not null,
  locale text not null default 'en' check (locale in ('en', 'es')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles for select
  to authenticated using ((select auth.uid()) = id);
create policy "profiles_insert_own" on public.profiles for insert
  to authenticated with check ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles for update
  to authenticated using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

grant select, insert, update on public.profiles to authenticated;

-- 2. Creator portfolios (public catalog & shareable /creator/@handle pages)
create table public.creator_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_id text references auth."user"(id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9_-]{3,32}$'),
  display_name text not null,
  location text not null,
  age_range text not null,
  languages text[] not null default array['EN', 'ES'],
  tier text not null default 'bronze' check (tier in ('bronze', 'silver', 'gold')),
  tagline text not null default '',
  bio text not null default '',
  accent_color text not null default '#2948e8',
  niches text[] not null default '{}',
  formats text[] not null default '{}',
  completed_jobs integer not null default 0 check (completed_jobs >= 0),
  rating numeric(3, 2) not null default 5.00 check (rating >= 0 and rating <= 5),
  on_time_pct integer not null default 100 check (on_time_pct >= 0 and on_time_pct <= 100),
  median_views integer not null default 0 check (median_views >= 0),
  ugc_rate_cents integer not null default 3500 check (ugc_rate_cents >= 2500),
  canvas_base_cents integer not null default 30000 check (canvas_base_cents >= 25000),
  is_verified boolean not null default false,
  is_public boolean not null default true,
  featured_clips jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index creator_profiles_owner_idx on public.creator_profiles (owner_id);
create index creator_profiles_tier_public_idx on public.creator_profiles (tier, is_public);

alter table public.creator_profiles enable row level security;

create policy "creator_profiles_public_read" on public.creator_profiles for select
  to anon, authenticated using (is_public = true or (select auth.uid()) = owner_id);
create policy "creator_profiles_insert_own" on public.creator_profiles for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "creator_profiles_update_own" on public.creator_profiles for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "creator_profiles_delete_own" on public.creator_profiles for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select on public.creator_profiles to anon;
grant select, insert, update, delete on public.creator_profiles to authenticated;

-- 3. Brand workspaces
create table public.brands (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  name text not null,
  website_url text not null,
  category text not null default 'Mobile App',
  target_audience text not null default '',
  value_proposition text not null default '',
  tone text not null default 'Authentic, direct, creator-native',
  plan text not null default 'growth' check (plan in ('basic', 'growth', 'scale')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index brands_owner_idx on public.brands (owner_id);

alter table public.brands enable row level security;

create policy "brands_select_own" on public.brands for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "brands_insert_own" on public.brands for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "brands_update_own" on public.brands for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "brands_delete_own" on public.brands for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.brands to authenticated;

-- 4. Campaigns (Classic UGC per video + Canvas monthly base + view bonus)
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete set null,
  title text not null,
  product_url text not null default '',
  format text not null check (format in ('classic_ugc', 'canvas')),
  tier text not null default 'silver' check (tier in ('bronze', 'silver', 'gold')),
  target_duration_sec integer not null default 35 check (target_duration_sec between 10 and 120),
  required_mentions text[] not null default '{}',
  required_disclosure text not null default '#Ad',
  cta text not null default '',
  brief_json jsonb not null default '{}'::jsonb,
  weekly_payout_cents integer not null default 12500 check (weekly_payout_cents > 0),
  status text not null default 'active' check (status in ('draft', 'active', 'paused', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index campaigns_owner_idx on public.campaigns (owner_id);
create index campaigns_brand_idx on public.campaigns (brand_id);

alter table public.campaigns enable row level security;

create policy "campaigns_select_own" on public.campaigns for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "campaigns_insert_own" on public.campaigns for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "campaigns_update_own" on public.campaigns for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "campaigns_delete_own" on public.campaigns for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.campaigns to authenticated;

-- 5. Video deliverables + Amazon Bedrock AI verification reports
create table public.deliverables (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete set null,
  creator_handle text not null default '',
  title text not null,
  s3_key text,
  duration_sec integer not null default 30 check (duration_sec > 0),
  transcript text not null default '',
  ai_review_json jsonb not null default '{}'::jsonb,
  status text not null default 'pending_review'
    check (status in ('pending_review', 'ai_approved', 'changes_requested', 'approved')),
  payout_stage text not null default 'pending_release'
    check (payout_stage in ('paid', 'pending_release', 'scheduled')),
  brand_feedback text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index deliverables_owner_idx on public.deliverables (owner_id);
create index deliverables_campaign_idx on public.deliverables (campaign_id);

alter table public.deliverables enable row level security;

create policy "deliverables_select_own" on public.deliverables for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "deliverables_insert_own" on public.deliverables for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "deliverables_update_own" on public.deliverables for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "deliverables_delete_own" on public.deliverables for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.deliverables to authenticated;
