export type SafetyGrade = "green" | "yellow" | "red";

export interface AreaScore {
  pass_rate: number;
  baseline_rate: number;
  lift: number;
  n_tasks: number;
  n_runs: number;
  consistency: number;
  confidence: "low" | "medium" | "high";
  label: string;
  agent: string;
  model: string;
}

export interface FindingReply {
  id: string;
  author_handle: string;
  body: string;
  verified_owner: boolean;
  created_at: string;
}

export interface Finding {
  id: string;
  rule_id: string;
  category: string | null;
  severity: "info" | "low" | "medium" | "high" | "critical";
  file_path: string | null;
  line: number | null;
  snippet_redacted: string | null;
  message: string;
  replies?: FindingReply[];
}

export interface TestTask {
  id: string;
  task_key: string;
  area: string;
  origin: string;
  prompt: string;
  fixtures: string[];
  checks: Array<Record<string, unknown>>;
}

export interface VersionSummary {
  id: string;
  commit_sha: string;
  tag: string | null;
  tree_hash: string | null;
  size_bytes: number;
  file_count: number;
  declared_tools: string[];
  scanner_version: string | null;
  ruleset_version: string | null;
  safety_score: number | null;
  safety_grade: SafetyGrade | null;
  grade_regression: boolean;
  previous_grade: SafetyGrade | null;
  permissions: Record<string, boolean>;
  permission_labels: string[];
  summary: string | null;
  triage_label?: "likely_false_positive" | "needs_review" | "confirmed_risk" | null;
  triage_reason?: string | null;
  triage_model?: string | null;
  triaged_at?: string | null;
  scanned_at: string | null;
  performance: {
    overall: number | null;
    overall_lift: number | null;
    confidence: string | null;
    tested_with: string | null;
    areas: Record<string, AreaScore>;
  };
}

export interface SkillCardData {
  id: string;
  source: string;
  source_id: string;
  kind: "skill" | "mcp_server";
  name: string;
  description: string | null;
  license: string | null;
  homepage: string | null;
  stars: number;
  categories?: string[];
  status: string;
  first_seen_at: string;
  finding_count: number;
  version: VersionSummary | null;
  install: {
    source: string;
    pinned_sha: string | null;
    tree_hash: string | null;
  };
}

export interface SkillDetail extends SkillCardData {
  version_history: Array<{
    commit_sha: string;
    tag: string | null;
    safety_score: number | null;
    safety_grade: SafetyGrade | null;
    grade_regression: boolean;
    previous_grade: SafetyGrade | null;
    scanned_at: string | null;
    scanner_version: string | null;
    ruleset_version: string | null;
  }>;
  claims: Array<{
    github_username: string;
    status: string;
    verified_at: string | null;
  }>;
  findings?: Finding[];
  tests?: TestTask[];
}

export interface SkillDocItem {
  filename: string;
  markdown: string;
  truncated: boolean;
  source_url: string | null;
}

export interface SkillReadmeResponse {
  skill_id: string;
  source: string;
  source_id: string;
  commit_sha: string | null;
  docs: SkillDocItem[];
}

export interface RegistryStats {
  total_skills: number;
  delisted_or_takedown: number;
  grades: { green: number; yellow: number; red: number; unscanned: number };
  flagged_count: number;
  flagged_pct: number;
  red_pct: number;
  kinds: { skill: number; mcp_server: number };
  findings_by_category: Record<string, number>;
  categories?: Record<string, number>;
  areas: string[];
  queue: Record<string, number>;
  open_takedowns: number;
  backend: string;
}
