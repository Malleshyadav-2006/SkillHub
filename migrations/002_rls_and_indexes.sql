-- SkillHub indexes and Supabase Row-Level Security (RLS) policies
-- Backend API uses the Postgres connection string (service role / owner) and enforces authorization.
-- Public anonymous PostgREST access is locked down to read-only active registry data.

create index if not exists idx_skills_status_kind on skills (status, kind);
create index if not exists idx_skills_search on skills using gin (to_tsvector('english', coalesce(name, '') || ' ' || coalesce(description, '')));
create index if not exists idx_versions_skill_created on versions (skill_id, created_at desc);
create index if not exists idx_versions_grade on versions (safety_grade, safety_score desc);
create index if not exists idx_findings_version_severity on findings (version_id, severity);
create index if not exists idx_scores_version_area on scores (version_id, area);
create index if not exists idx_scores_area_lift on scores (area, lift desc, pass_rate desc);
create index if not exists idx_test_tasks_version_area on test_tasks (version_id, area);
create index if not exists idx_test_runs_task_variant on test_runs (task_id, variant);
create index if not exists idx_jobs_claimable on jobs (state, run_after, priority, id) where state = 'queued';
create index if not exists idx_jobs_expired_lease on jobs (lease_until) where state = 'running';
create index if not exists idx_claims_skill on claims (skill_id, status);
create index if not exists idx_takedowns_status on takedowns (status, created_at desc);

-- Enable RLS on every table
alter table skills enable row level security;
alter table versions enable row level security;
alter table findings enable row level security;
alter table finding_replies enable row level security;
alter table test_tasks enable row level security;
alter table test_runs enable row level security;
alter table scores enable row level security;
alter table jobs enable row level security;
alter table claims enable row level security;
alter table takedowns enable row level security;
alter table api_keys enable row level security;
alter table crawler_cursors enable row level security;

-- Public read-only policies for non-sensitive registry records
drop policy if exists public_read_active_skills on skills;
create policy public_read_active_skills on skills
  for select using (status = 'active');

drop policy if exists public_read_active_versions on versions;
create policy public_read_active_versions on versions
  for select using (
    exists (select 1 from skills s where s.id = versions.skill_id and s.status = 'active')
  );

drop policy if exists public_read_active_findings on findings;
create policy public_read_active_findings on findings
  for select using (
    exists (
      select 1 from versions v
      join skills s on s.id = v.skill_id
      where v.id = findings.version_id and s.status = 'active'
    )
  );

drop policy if exists public_read_finding_replies on finding_replies;
create policy public_read_finding_replies on finding_replies
  for select using (true);

drop policy if exists public_read_active_scores on scores;
create policy public_read_active_scores on scores
  for select using (
    exists (
      select 1 from versions v
      join skills s on s.id = v.skill_id
      where v.id = scores.version_id and s.status = 'active'
    )
  );

drop policy if exists public_read_active_tasks on test_tasks;
create policy public_read_active_tasks on test_tasks
  for select using (
    exists (
      select 1 from versions v
      join skills s on s.id = v.skill_id
      where v.id = test_tasks.version_id and s.status = 'active'
    )
  );

-- Sensitive tables (jobs, claims, takedowns, api_keys, crawler_cursors, test_runs)
-- have NO public policies; only the server-side service role / DB owner may access them.
