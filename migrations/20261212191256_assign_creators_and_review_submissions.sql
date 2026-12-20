-- A creator shares a random routing code. Knowing it permits assigning work,
-- never reading the profile, campaign or submissions.
alter table public.profiles add column creator_code uuid unique;
update public.profiles set creator_code = gen_random_uuid() where role = 'creator';

create function public.manage_creator_code() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.role = 'brand' then
    new.creator_code := null;
  elsif tg_op = 'INSERT' or old.role <> 'creator' then
    new.creator_code := gen_random_uuid();
  else
    new.creator_code := old.creator_code;
  end if;
  return new;
end;
$$;
revoke execute on function public.manage_creator_code() from public;
create trigger set_creator_code before insert or update on public.profiles
  for each row execute function public.manage_creator_code();

-- Share a fixed copy of the creative brief, not the private campaign or budget.
create table public.campaign_assignments (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  creator_code uuid not null references public.profiles(creator_code) on delete cascade,
  creator_label text not null check (length(btrim(creator_label)) between 1 and 80),
  brief_json jsonb not null,
  created_at timestamptz not null default now(),
  unique (campaign_id, creator_code),
  unique (id, campaign_id)
);
create index assignments_brand_idx on public.campaign_assignments(owner_id);
create index assignments_creator_idx on public.campaign_assignments(creator_code);
alter table public.campaign_assignments enable row level security;
grant select, insert (campaign_id, creator_code, creator_label, brief_json)
  on public.campaign_assignments to authenticated;
create policy assignments_participants on public.campaign_assignments for select to authenticated
  using (owner_id = (select auth.uid()) or creator_code = (
    select p.creator_code from public.profiles p where p.id = (select auth.uid()) and p.role = 'creator'
  ));
create policy assignments_brand on public.campaign_assignments for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'brand')
    and exists (select 1 from public.campaigns c
      where c.id = campaign_assignments.campaign_id and c.owner_id = (select auth.uid())
        and c.brief_json = campaign_assignments.brief_json)
  );

-- Existing standalone rows remain readable by their owner. New submissions
-- must belong to an assignment. A revision is a new row, never an overwrite.
alter table public.deliverables
  add column assignment_id uuid,
  add column disclosure_overlay boolean not null default false,
  add column face_on_camera boolean not null default false,
  add column audio_clear boolean not null default false,
  add foreign key (assignment_id, campaign_id)
    references public.campaign_assignments(id, campaign_id) on delete cascade,
  add constraint assigned_submission_content check (assignment_id is null or (
    campaign_id is not null and length(btrim(title)) between 1 and 180
    and length(btrim(transcript)) between 1 and 12000
    and duration_sec between 1 and 3600 and length(brand_feedback) <= 2000
    and (status <> 'changes_requested' or length(btrim(brand_feedback)) > 0)
  ));
create index submissions_history_idx on public.deliverables(assignment_id, created_at);
create unique index one_current_submission on public.deliverables(assignment_id)
  where status <> 'changes_requested';

drop policy deliverables_insert_own on public.deliverables;
drop policy deliverables_update_own on public.deliverables;
drop policy deliverables_delete_own on public.deliverables;
revoke insert, update, delete on public.deliverables from authenticated;
grant insert (assignment_id, campaign_id, title, transcript, duration_sec,
  disclosure_overlay, face_on_camera, audio_clear) on public.deliverables to authenticated;
grant update (ai_review_json, status, brand_feedback) on public.deliverables to authenticated;

create policy submissions_creator on public.deliverables for insert to authenticated
  with check (owner_id = (select auth.uid()) and assignment_id is not null
    and status = 'pending_review' and brand_feedback = '' and ai_review_json = '{}'::jsonb
    and exists (select 1 from public.campaign_assignments a
      join public.profiles p on p.creator_code = a.creator_code
      where a.id = deliverables.assignment_id and a.campaign_id = deliverables.campaign_id
        and p.id = (select auth.uid()) and p.role = 'creator'));
create policy submissions_brand_read on public.deliverables for select to authenticated
  using (exists (select 1 from public.campaign_assignments a
    where a.id = deliverables.assignment_id and a.owner_id = (select auth.uid())));
create policy submissions_brand_review on public.deliverables for update to authenticated
  using (status = 'pending_review' and exists (select 1 from public.campaign_assignments a
    where a.id = deliverables.assignment_id and a.owner_id = (select auth.uid())))
  with check (status in ('pending_review', 'approved', 'changes_requested')
    and exists (select 1 from public.campaign_assignments a
      where a.id = deliverables.assignment_id and a.owner_id = (select auth.uid())));

-- Record the report before the human decision. Neither can replace a prior
-- result. Conditional writes and the partial index also cover competing tabs.
create function public.check_review_transition() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if old.ai_review_json = '{}'::jsonb then
    if new.status <> 'pending_review' or new.brand_feedback <> ''
      or (new.ai_review_json->>'verdict' in ('ai_approved','changes_requested')) is not true
      or jsonb_typeof(new.ai_review_json->'checks') is distinct from 'array'
      or new.ai_review_json->>'transcript' is distinct from old.transcript then
      raise exception 'A review must match the pending submission';
    end if;
  elsif new.ai_review_json is distinct from old.ai_review_json
      or new.status not in ('approved', 'changes_requested') then
    raise exception 'Keep the saved report and record a decision';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function public.check_review_transition() from public;
create trigger check_review before update of status, brand_feedback, ai_review_json
  on public.deliverables for each row when (old.assignment_id is not null)
  execute function public.check_review_transition();
