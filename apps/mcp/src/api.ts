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

export interface SkillSummary {
  id: string;
  source: string;
  source_id: string;
  kind: "skill" | "mcp_server";
  name: string;
  description: string | null;
  license: string | null;
  stars: number;
  finding_count: number;
  version: {
    commit_sha: string;
    tree_hash: string | null;
    safety_score: number | null;
    safety_grade: "green" | "yellow" | "red" | null;
    permission_labels: string[];
    summary: string | null;
    performance: {
      overall: number | null;
      overall_lift: number | null;
      confidence: string | null;
      tested_with: string | null;
      areas: Record<string, AreaScore>;
    };
  } | null;
  install: {
    source: string;
    pinned_sha: string | null;
    tree_hash: string | null;
  };
}

export interface SkillReport extends SkillSummary {
  findings?: Array<{
    id: string;
    rule_id: string;
    severity: string;
    file_path: string;
    line: number;
    snippet_redacted: string;
    message: string;
  }>;
  tests?: Array<{
    task_key: string;
    area: string;
    origin: string;
    prompt: string;
  }>;
}

export class SkillHubApiClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor(baseUrl?: string, apiKey?: string) {
    this.baseUrl = (baseUrl || process.env.SKILLHUB_API_URL || "http://localhost:8000").replace(/\/+$/, "");
    this.apiKey = apiKey || process.env.SKILLHUB_API_KEY || "";
  }

  private async getJson<T>(path: string, params?: Record<string, string | number | undefined>): Promise<T> {
    const url = new URL(`${this.baseUrl}${path}`);
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== "") {
          url.searchParams.set(key, String(value));
        }
      }
    }
    const headers: Record<string, string> = {
      Accept: "application/json",
      "User-Agent": "SkillHubMCP/0.1.0",
    };
    if (this.apiKey) {
      headers["X-API-Key"] = this.apiKey;
    }
    const res = await fetch(url, { headers });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`SkillHub API error ${res.status}: ${text}`);
    }
    return (await res.json()) as T;
  }

  async searchSkills(query: string, area?: string, minSafety?: string): Promise<{ items: SkillSummary[]; total: number }> {
    return this.getJson("/v1/skills", { q: query, area, min_safety: minSafety, limit: 20 });
  }

  async getSkillReport(id: string): Promise<SkillReport> {
    return this.getJson(`/v1/skills/${encodeURIComponent(id)}`);
  }

  async recommendSkills(taskDescription: string, area?: string, minSafety: "green" | "yellow" = "yellow"): Promise<{ items: SkillSummary[]; policy: string }> {
    return this.getJson("/v1/recommend", { task: taskDescription, area, min_safety: minSafety, limit: 5 });
  }
}
