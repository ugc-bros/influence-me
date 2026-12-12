-- The existing insert policy checks both the assignment and the creator.
-- A video belongs to one version. Never allow a later edit to switch the file.
create policy submission_video_scope on public.deliverables as restrictive
  for insert to authenticated with check (
    s3_key is null or (
      campaign_id is not null and assignment_id is not null and
      s3_key ~ ('^onset/videos/' || campaign_id::text || '/' || assignment_id::text ||
        '/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
    )
  );
create unique index one_submission_per_video on public.deliverables(s3_key)
  where s3_key like 'onset/videos/%';
grant insert (s3_key) on public.deliverables to authenticated;
