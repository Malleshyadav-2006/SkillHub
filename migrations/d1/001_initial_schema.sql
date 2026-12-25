-- SkillHub Cloudflare D1 (SQLite) initial schema
-- Exact table parity with migrations/001_initial_schema.sql and services/common/db.py

create table if not exists skills (
  id text primary key,
  source text not null check (source in ('github', 'npm', 'pypi', 'mcp-registry', 'local')),
  source_id text not null,
  kind text not null check (kind in ('skill', 'mcp_server')),
  name text not null,
  description text,
  license text,
  homepage text,
  stars integer not null default 0,
  status text not null default 'active' check (status in ('active', 'delisted', 'takedown')),
  status_reason text,
  latest_commit_sha text,
  first_seen_at text not null,
  updated_at text not null,
  unique (source, source_id)
);

create table if not exists versions (
  id text primary key,
  skill_id text not null references skills(id) on delete cascade,
  commit_sha text not null,
  tag text,
  tree_hash text,
  snapshot_key text,
  size_bytes integer not null default 0,
  file_count integer not null default 0,
  declared_tools text not null default '[]',
  scanner_version text,
  ruleset_version text,
  safety_score integer check (safety_score is null or (safety_score >= 0 and safety_score <= 100)),
  safety_grade text check (safety_grade is null or safety_grade in ('green', 'yellow', 'red')),
  permissions text not null default '{}',
  summary text,
  grade_regression integer not null default 0,
  previous_grade text check (previous_grade is null or previous_grade in ('green', 'yellow', 'red')),
  scanned_at text,
  created_at text not null,
  unique (skill_id, commit_sha)
);

create table if not exists findings (
  id text primary key,
  version_id text not null references versions(id) on delete cascade,
  rule_id text not null,
  category text,
  severity text not null check (severity in ('info', 'low', 'medium', 'high', 'critical')),
  file_path text,
  line integer,
  snippet_redacted text,
  message text not null,
  created_at text not null
);

create table if not exists finding_replies (
  id text primary key,
  finding_id text not null references findings(id) on delete cascade,
  author_handle text not null,
  body text not null,
  verified_owner integer not null default 0,
  created_at text not null
);

create table if not exists test_tasks (
  id text primary key,
  version_id text not null references versions(id) on delete cascade,
  task_key text not null,
  area text not null,
  origin text not null check (origin in ('author', 'generated', 'template', 'verified')),
  prompt text not null,
  fixtures text not null default '[]',
  checks text not null default '[]',
  created_at text not null,
  unique (version_id, task_key)
);

create table if not exists test_runs (
  id text primary key,
  task_id text not null references test_tasks(id) on delete cascade,
  variant text not null check (variant in ('with_skill', 'baseline')),
  run_index integer not null check (run_index >= 0),
  agent text,
  model text not null,
  passed integer not null,
  score real not null default 0,
  tokens_in integer not null default 0,
  tokens_out integer not null default 0,
  duration_ms integer not null default 0,
  transcript_key text,
  created_at text not null
);

create table if not exists scores (
  id text primary key,
  version_id text not null references versions(id) on delete cascade,
  area text not null,
  pass_rate real not null,
  baseline_rate real not null,
  lift real not null,
  n_tasks integer not null,
  n_runs integer not null,
  consistency real not null,
  confidence text not null check (confidence in ('low', 'medium', 'high')),
  label text not null default 'Auto-tested' check (label in ('Auto-tested', 'Author-tested', 'Verified')),
  agent text,
  model text not null,
  evaluated_at text not null,
  unique (version_id, area, model)
);

create table if not exists jobs (
  id integer primary key autoincrement,
  type text not null check (type in ('discover', 'fetch', 'scan', 'summarize', 'gen_tests', 'run_tests', 'monitor')),
  payload text not null default '{}',
  dedupe_key text unique,
  priority integer not null default 100,
  state text not null default 'queued' check (state in ('queued', 'running', 'done', 'failed', 'dead')),
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  run_after text not null,
  lease_until text,
  locked_by text,
  last_error text,
  created_at text not null,
  updated_at text not null
);

create table if not exists claims (
  id text primary key,
  skill_id text not null references skills(id) on delete cascade,
  github_username text not null,
  contact_email text,
  verification_method text not null check (verification_method in ('repo_file', 'github_oauth')),
  verification_token text not null,
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  notes text,
  created_at text not null,
  verified_at text
);

create table if not exists takedowns (
  id text primary key,
  skill_id text references skills(id) on delete set null,
  source_id text not null,
  requester_name text not null,
  requester_email text not null,
  reason text not null,
  status text not null default 'open' check (status in ('open', 'reviewing', 'approved', 'rejected')),
  audit_trail text not null default '[]',
  created_at text not null,
  resolved_at text
);

create table if not exists api_keys (
  id text primary key,
  key_hash text not null unique,
  key_prefix text not null,
  owner text not null,
  tier text not null default 'free' check (tier in ('free', 'pro', 'worker', 'admin')),
  rate_limit_per_min integer not null default 60,
  revoked integer not null default 0,
  last_used_at text,
  created_at text not null
);

create table if not exists crawler_cursors (
  source text primary key,
  cursor text,
  etag text,
  metadata text not null default '{}',
  updated_at text not null
);

-- Indexes for search, queue claiming, findings, scores, and moderation
create index if not exists idx_skills_status_kind on skills (status, kind);
create index if not exists idx_versions_skill_created on versions (skill_id, created_at desc);
create index if not exists idx_versions_grade on versions (safety_grade, safety_score desc);
create index if not exists idx_findings_version_severity on findings (version_id, severity);
create index if not exists idx_finding_replies_finding on finding_replies (finding_id, created_at);
create index if not exists idx_scores_version_area on scores (version_id, area);
create index if not exists idx_scores_area_lift on scores (area, lift desc, pass_rate desc);
create index if not exists idx_test_tasks_version_area on test_tasks (version_id, area);
create index if not exists idx_test_runs_task_variant on test_runs (task_id, variant);
create index if not exists idx_jobs_claimable on jobs (state, run_after, priority, id);
create index if not exists idx_jobs_expired_lease on jobs (lease_until);
create index if not exists idx_claims_skill on claims (skill_id, status);
create index if not exists idx_takedowns_status on takedowns (status, created_at desc);
