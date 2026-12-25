-- SkillHub initial Postgres schema (Supabase-compatible)
-- All scores belong to an exact commit version, never to a mutable repository ref.

create extension if not exists pgcrypto;

create table if not exists skills (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('github', 'npm', 'pypi', 'mcp-registry', 'local')),
  source_id text not null,              -- e.g. owner/repo or package name
  kind text not null check (kind in ('skill', 'mcp_server')),
  name text not null,
  description text,
  license text,
  homepage text,
  stars int not null default 0,
  status text not null default 'active' check (status in ('active', 'delisted', 'takedown')),
  status_reason text,
  latest_commit_sha text,
  first_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, source_id)
);

create table if not exists versions (
  id uuid primary key default gen_random_uuid(),
  skill_id uuid not null references skills(id) on delete cascade,
  commit_sha text not null,
  tag text,
  tree_hash text,                       -- SHA-256 of canonical extracted file tree
  snapshot_key text,                    -- private object storage key (never served publicly)
  size_bytes bigint not null default 0,
  file_count int not null default 0,
  declared_tools jsonb not null default '[]'::jsonb,
  scanner_version text,
  ruleset_version text,
  safety_score int check (safety_score between 0 and 100),
  safety_grade text check (safety_grade in ('green', 'yellow', 'red')),
  permissions jsonb not null default '{}'::jsonb,
  summary text,                         -- 2-line plain-English summary
  grade_regression boolean not null default false,
  previous_grade text check (previous_grade is null or previous_grade in ('green', 'yellow', 'red')),
  scanned_at timestamptz,
  created_at timestamptz not null default now(),
  unique (skill_id, commit_sha)
);

create table if not exists findings (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references versions(id) on delete cascade,
  rule_id text not null,
  category text,
  severity text not null check (severity in ('info', 'low', 'medium', 'high', 'critical')),
  file_path text,
  line int,
  snippet_redacted text,                -- secrets are always redacted before storage
  message text not null,
  created_at timestamptz not null default now()
);

create table if not exists finding_replies (
  id uuid primary key default gen_random_uuid(),
  finding_id uuid not null references findings(id) on delete cascade,
  author_handle text not null,
  body text not null,
  verified_owner boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists test_tasks (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references versions(id) on delete cascade,
  task_key text not null,
  area text not null,                   -- tag: tables, scanned-files, ...
  origin text not null check (origin in ('author', 'generated', 'template', 'verified')),
  prompt text not null,
  fixtures jsonb not null default '[]'::jsonb,
  checks jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (version_id, task_key)
);

create table if not exists test_runs (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references test_tasks(id) on delete cascade,
  variant text not null check (variant in ('with_skill', 'baseline')),
  run_index int not null check (run_index >= 0),
  agent text,
  model text not null,
  passed boolean not null,
  score numeric not null default 0,
  tokens_in int not null default 0,
  tokens_out int not null default 0,
  duration_ms int not null default 0,
  transcript_key text,
  created_at timestamptz not null default now()
);

create table if not exists scores (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references versions(id) on delete cascade,
  area text not null,
  pass_rate numeric not null,
  baseline_rate numeric not null,
  lift numeric not null,
  n_tasks int not null,
  n_runs int not null,
  consistency numeric not null,
  confidence text not null check (confidence in ('low', 'medium', 'high')),
  label text not null default 'Auto-tested' check (label in ('Auto-tested', 'Author-tested', 'Verified')),
  agent text,
  model text not null,
  evaluated_at timestamptz not null default now(),
  unique (version_id, area, model)
);

create table if not exists jobs (
  id bigserial primary key,
  type text not null check (type in ('discover', 'fetch', 'scan', 'summarize', 'gen_tests', 'run_tests', 'monitor')),
  payload jsonb not null default '{}'::jsonb,
  dedupe_key text unique,               -- e.g. 'scan:<repo>:<sha>:<scanner_version>'
  priority int not null default 100,    -- lower runs first
  state text not null default 'queued' check (state in ('queued', 'running', 'done', 'failed', 'dead')),
  attempts int not null default 0,
  max_attempts int not null default 5,
  run_after timestamptz not null default now(),
  lease_until timestamptz,
  locked_by text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists claims (
  id uuid primary key default gen_random_uuid(),
  skill_id uuid not null references skills(id) on delete cascade,
  github_username text not null,
  contact_email text,
  verification_method text not null check (verification_method in ('repo_file', 'github_oauth')),
  verification_token text not null,
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  notes text,
  created_at timestamptz not null default now(),
  verified_at timestamptz
);

create table if not exists takedowns (
  id uuid primary key default gen_random_uuid(),
  skill_id uuid references skills(id) on delete set null,
  source_id text not null,
  requester_name text not null,
  requester_email text not null,
  reason text not null,
  status text not null default 'open' check (status in ('open', 'reviewing', 'approved', 'rejected')),
  audit_trail jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists api_keys (
  id uuid primary key default gen_random_uuid(),
  key_hash text not null unique,        -- SHA-256 hash; raw key never stored
  key_prefix text not null,
  owner text not null,
  tier text not null default 'free' check (tier in ('free', 'pro', 'worker', 'admin')),
  rate_limit_per_min int not null default 60,
  revoked boolean not null default false,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists crawler_cursors (
  source text primary key,
  cursor text,
  etag text,
  metadata jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
