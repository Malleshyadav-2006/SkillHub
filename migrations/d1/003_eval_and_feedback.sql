-- Real-time A/B eval cache (with_skill vs baseline) and real-world feedback signals

create table if not exists live_evals (
  id text primary key,
  skill_id text not null references skills(id) on delete cascade,
  version_id text references versions(id) on delete set null,
  commit_sha text,
  prompt text not null,
  prompt_hash text not null,
  model text not null,
  baseline_output text not null,
  with_skill_output text not null,
  baseline_ms integer not null default 0,
  with_skill_ms integer not null default 0,
  baseline_score integer not null default 0,
  with_skill_score integer not null default 0,
  winner text not null check (winner in ('with_skill', 'baseline', 'tie')),
  judge_reason text not null default '',
  lift_pts integer not null default 0,
  created_at text not null
);

create table if not exists feedback (
  id text primary key,
  skill_id text not null references skills(id) on delete cascade,
  outcome text not null check (outcome in ('worked', 'partial', 'failed')),
  task_summary text,
  agent text,
  created_at text not null
);

create unique index if not exists idx_live_evals_cache on live_evals (skill_id, prompt_hash, model);
create index if not exists idx_live_evals_skill_created on live_evals (skill_id, created_at desc);
create index if not exists idx_live_evals_created on live_evals (created_at);
create index if not exists idx_feedback_skill on feedback (skill_id, created_at desc);
