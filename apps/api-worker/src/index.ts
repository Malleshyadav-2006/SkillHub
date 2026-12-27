/**
 * SkillHub REST API v1 running natively on Cloudflare Workers + D1.
 * Full parity with apps/api (FastAPI), plus POST /v1/worker/ingest for Python crawler/scanner sync.
 */

import { Hono } from "hono";
import { cors } from "hono/cors";
import { z } from "zod";
import {
  constantTimeTokenEqual,
  extractBearer,
  generateOpaqueToken,
  hashApiKey,
} from "./auth";
import { classifyCategories } from "./categorizer";
import { type AiBinding, AUTO_EVAL_DAILY_CAP, buildCategoryTask, EVAL_MODEL, runLiveAbEval } from "./eval";
import { handleMcpRequest, MCP_INFO } from "./mcp";
import { AUTO_TRIAGE_DAILY_CAP, triageFindings } from "./triage";
import {
  claimJob,
  dedupeSkills,
  enqueueJob,
  getSkillDetail,
  getStats,
  getVersionReport,
  ingestScanPayload,
  reapExpiredLeases,
  recommendSkills,
  resolveSkillRow,
  saveTasksAndScores,
  searchSkills,
} from "./db";

type WorkerEnv = {
  DB: D1Database;
  AI?: AiBinding;
  SCANNER_VERSION: string;
  RULESET_VERSION: string;
  ENVIRONMENT: string;
  ADMIN_API_TOKEN?: string;
  WORKER_API_TOKEN?: string;
  API_KEY_PEPPER?: string;
  CORS_ORIGINS?: string;
};

const REPO_RE = /^(?:https?:\/\/github\.com\/)?([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?\/?$/;

const submitSchema = z.object({
  source: z.enum(["github", "npm", "pypi", "mcp-registry"]).default("github"),
  source_id: z.string().min(2).max(200),
  kind: z.enum(["skill", "mcp_server"]).default("skill"),
  notes: z.string().max(500).optional().nullable(),
});

const claimSchema = z.object({
  skill_id: z.string().min(1).max(200),
  github_username: z.string().min(1).max(80),
  contact_email: z.string().max(160).optional().nullable(),
  verification_method: z.enum(["repo_file", "github_oauth"]).default("repo_file"),
  notes: z.string().max(500).optional().nullable(),
});

const takedownSchema = z.object({
  source_id: z.string().min(1).max(200),
  requester_name: z.string().min(1).max(120),
  requester_email: z.string().min(3).max(160),
  reason: z.string().min(10).max(2000),
});

const replySchema = z.object({
  author_handle: z.string().min(1).max(80),
  body: z.string().min(3).max(2000),
});

const workerClaimSchema = z.object({
  worker_id: z.string().min(1).max(120),
  job_types: z.array(z.enum(["summarize", "gen_tests", "run_tests"])).default(["summarize", "gen_tests", "run_tests"]),
  lease_seconds: z.number().int().min(60).max(3600).default(900),
});

const workerHeartbeatSchema = z.object({
  worker_id: z.string().min(1),
  lease_seconds: z.number().int().min(60).max(3600).default(900),
});

const workerCompleteSchema = z.object({
  worker_id: z.string().min(1),
  summary: z.string().max(500).optional().nullable(),
  tasks: z.array(z.record(z.string(), z.unknown())).default([]),
  scores: z.array(z.record(z.string(), z.unknown())).default([]),
});

const workerFailSchema = z.object({
  worker_id: z.string().min(1),
  error: z.string().max(1000),
});

const ingestSchema = z.object({
  source: z.enum(["github", "npm", "pypi", "mcp-registry", "local"]),
  source_id: z.string().min(1).max(200),
  kind: z.enum(["skill", "mcp_server"]),
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional().nullable(),
  license: z.string().max(80).optional().nullable(),
  homepage: z.string().max(300).optional().nullable(),
  stars: z.number().int().min(0).default(0),
  categories: z.array(z.string().max(40)).max(6).optional(),
  commit_sha: z.string().min(4).max(64),
  tag: z.string().max(80).optional().nullable(),
  tree_hash: z.string().max(128).optional().nullable(),
  snapshot_key: z.string().max(300).optional().nullable(),
  size_bytes: z.number().int().min(0).default(0),
  file_count: z.number().int().min(0).default(0),
  declared_tools: z.array(z.string()).default([]),
  scanner_version: z.string().default("1.0.0"),
  ruleset_version: z.string().default("1.0.0"),
  safety_score: z.number().int().min(0).max(100),
  safety_grade: z.enum(["green", "yellow", "red"]),
  permissions: z.record(z.string(), z.boolean()),
  summary: z.string().max(500).optional().nullable(),
  findings: z
    .array(
      z.object({
        rule_id: z.string(),
        category: z.string().optional(),
        severity: z.enum(["info", "low", "medium", "high", "critical"]),
        file_path: z.string().optional(),
        line: z.number().int().optional(),
        snippet_redacted: z.string().optional(),
        message: z.string(),
      }),
    )
    .default([]),
  tasks: z
    .array(
      z.object({
        task_key: z.string(),
        area: z.string(),
        origin: z.enum(["author", "generated", "template", "verified"]),
        prompt: z.string(),
        fixtures: z.array(z.string()).default([]),
        checks: z.array(z.record(z.string(), z.unknown())).default([]),
      }),
    )
    .default([]),
  scores: z
    .array(
      z.object({
        area: z.string(),
        pass_rate: z.number(),
        baseline_rate: z.number(),
        lift: z.number(),
        n_tasks: z.number().int(),
        n_runs: z.number().int(),
        consistency: z.number(),
        confidence: z.enum(["low", "medium", "high"]),
        label: z.enum(["Auto-tested", "Author-tested", "Verified"]).optional(),
        agent: z.string().optional(),
        model: z.string(),
      }),
    )
    .default([]),
});

const adminStatusSchema = z.object({
  status: z.enum(["active", "delisted", "takedown"]),
  reason: z.string().max(500).default(""),
});

const adminRetrySchema = z.object({
  job_id: z.number().int().optional().nullable(),
});

const adminApiKeySchema = z.object({
  owner: z.string().min(1).max(120),
  tier: z.enum(["free", "pro", "worker", "admin"]).default("free"),
  rate_limit_per_min: z.number().int().min(10).max(6000).default(60),
});

const app = new Hono<{ Bindings: WorkerEnv }>();

app.use("*", async (c, next) => {
  const configured = c.env.CORS_ORIGINS;
  const origin = configured
    ? configured.split(",").map((s) => s.trim()).filter(Boolean)
    : "*";
  return cors({
    origin,
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Authorization", "Content-Type", "X-API-Key", "Mcp-Session-Id"],
  })(c, next);
});

app.use("*", async (c, next) => {
  const start = Date.now();
  await next();
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  c.header("X-Frame-Options", "DENY");
  console.log(
    JSON.stringify({
      level: "INFO",
      event: "http_request",
      method: c.req.method,
      path: new URL(c.req.url).pathname,
      status: c.res.status,
      duration_ms: Date.now() - start,
    }),
  );
});

app.onError((err, c) => {
  console.error(
    JSON.stringify({
      level: "ERROR",
      event: "unhandled_error",
      path: new URL(c.req.url).pathname,
      error: err instanceof Error ? err.message : String(err),
    }),
  );
  return c.json({ error: { code: "http_500", message: "Internal server error" } }, 500);
});

app.notFound((c) => c.json({ error: { code: "http_404", message: "Not Found" } }, 404));

async function verifyBearerSecret(authHeader: string | undefined, expected: string | undefined) {
  if (!expected) return { ok: false, status: 503 as const, message: "Server token is not configured" };
  const provided = extractBearer(authHeader);
  if (!provided || !(await constantTimeTokenEqual(provided, expected))) {
    return { ok: false, status: 401 as const, message: "Invalid token" };
  }
  return { ok: true as const };
}

async function checkOptionalApiKey(c: { req: { header: (n: string) => string | undefined }; env: WorkerEnv }) {
  const raw = c.req.header("x-api-key");
  if (!raw) return true;
  const keyHash = await hashApiKey(raw, c.env.API_KEY_PEPPER ?? "");
  const row = await c.env.DB
    .prepare("select id, revoked from api_keys where key_hash = ?1")
    .bind(keyHash)
    .first<{ id: string; revoked: number }>();
  if (!row || row.revoked) return false;
  await c.env.DB
    .prepare("update api_keys set last_used_at = ?1 where id = ?2")
    .bind(new Date().toISOString(), row.id)
    .run();
  return true;
}

app.get("/", (c) =>
  c.json({
    service: "SkillHub API",
    version: "1.0.0",
    runtime: "cloudflare-workers",
    backend: "d1",
    scanner_version: c.env.SCANNER_VERSION || "1.0.0",
    health: "/health",
    endpoints: {
      skills: "/v1/skills",
      stats: "/v1/stats",
      recommend: "/v1/recommend?task=csv",
      submit: "/v1/submit",
      mcp: "/mcp",
    },
  }),
);

// Hosted remote MCP endpoint (Streamable HTTP JSON-RPC 2.0)
app.get("/mcp", (c) => c.json(MCP_INFO));

app.post("/mcp", async (c) => {
  const body = await c.req.json().catch(() => null);
  const { status, payload } = await handleMcpRequest(c.env.DB, body);
  if (status === 202 || payload === null) {
    return c.body(null, 202);
  }
  return c.json(payload, status as 200 | 400);
});

app.get("/health", async (c) => {
  const ping = await c.env.DB.prepare("select count(*) as c from skills").first<{ c: number }>();
  return c.json({
    status: "ok",
    backend: "d1",
    runtime: "cloudflare-workers",
    scanner_version: c.env.SCANNER_VERSION || "1.0.0",
    skills_count: Number(ping?.c ?? 0),
  });
});

app.get("/v1/skills", async (c) => {
  if (!(await checkOptionalApiKey(c))) {
    return c.json({ error: { code: "http_401", message: "Invalid or revoked API key" } }, 401);
  }
  const limit = Math.min(100, Math.max(1, Number(c.req.query("limit") ?? 24) || 24));
  const offset = Math.max(0, Number(c.req.query("offset") ?? 0) || 0);
  const data = await searchSkills(c.env.DB, {
    q: c.req.query("q") ?? "",
    kind: c.req.query("kind") ?? "",
    min_safety: c.req.query("min_safety") ?? "",
    category: c.req.query("category") ?? "",
    area: c.req.query("area") ?? "",
    license: c.req.query("license") ?? "",
    sort: c.req.query("sort") ?? "safety",
    limit,
    offset,
  });
  c.header("Cache-Control", "public, s-maxage=60, stale-while-revalidate=120");
  return c.json(data);
});

app.get("/v1/recommend", async (c) => {
  if (!(await checkOptionalApiKey(c))) {
    return c.json({ error: { code: "http_401", message: "Invalid or revoked API key" } }, 401);
  }
  const task = c.req.query("task") ?? "";
  const category = c.req.query("category") ?? "";
  const area = c.req.query("area") ?? "";
  const minSafety = c.req.query("min_safety") === "green" ? "green" : "yellow";
  const limit = Math.min(20, Math.max(1, Number(c.req.query("limit") ?? 5) || 5));
  const result = await recommendSkills(c.env.DB, { task, category, area, min_safety: minSafety, limit });
  c.header("Cache-Control", "public, s-maxage=60, stale-while-revalidate=120");
  return c.json({
    query: { task, category: category || null, area: area || null, min_safety: minSafety },
    task_analysis: result.analysis,
    alternatives_count: result.alternatives_count,
    policy: "Red-grade skills are excluded from recommendations. Always review findings and get user approval before installing.",
    items: result.items.map((r) => ({
      ...r.card,
      match_score: r.match_score,
      matched_terms: r.matched_terms,
      matched_categories: r.matched_categories,
      confidence_level: r.confidence_level,
      why_picked: r.why_picked,
    })),
  });
});

app.get("/v1/stats", async (c) => {
  if (!(await checkOptionalApiKey(c))) {
    return c.json({ error: { code: "http_401", message: "Invalid or revoked API key" } }, 401);
  }
  const stats = await getStats(c.env.DB);
  c.header("Cache-Control", "public, s-maxage=60, stale-while-revalidate=120");
  return c.json(stats);
});

function stripFrontmatter(md: string): string {
  return md.replace(/^---\s*\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)/, "").trim();
}

function redactInlineSecrets(text: string): string {
  return text
    .replace(/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g, "[REDACTED_PRIVATE_KEY]")
    .replace(/\bsk-[A-Za-z0-9_-]{16,}/g, "sk-[REDACTED]")
    .replace(/\bgh[pousr]_[A-Za-z0-9]{16,}/g, "gh_[REDACTED]")
    .replace(/\bAKIA[0-9A-Z]{16}\b/g, "AKIA[REDACTED]")
    .replace(/\bxox[baprs]-[A-Za-z0-9-]{12,}/g, "xox-[REDACTED]")
    .replace(/\bAIza[0-9A-Za-z_-]{30,}/g, "AIza[REDACTED]");
}

async function readBoundedText(resp: Response, maxBytes: number): Promise<{ text: string; truncated: boolean }> {
  if (!resp.body) return { text: "", truncated: false };
  const reader = resp.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      if (total + value.byteLength > maxBytes) {
        chunks.push(value.subarray(0, maxBytes - total));
        truncated = true;
        await reader.cancel();
        break;
      }
      chunks.push(value);
      total += value.byteLength;
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const ch of chunks) {
    merged.set(ch, offset);
    offset += ch.byteLength;
  }
  return { text: new TextDecoder("utf-8").decode(merged), truncated };
}

async function fetchPinnedGitHubDoc(
  sourceId: string,
  commitSha: string,
  candidates: string[],
): Promise<{ filename: string; markdown: string; truncated: boolean } | null> {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(sourceId)) return null;
  if (!/^[a-fA-F0-9]{7,40}$/.test(commitSha)) return null;
  for (const filename of candidates) {
    const rawUrl = `https://raw.githubusercontent.com/${sourceId}/${commitSha}/${filename}`;
    const resp = await fetch(rawUrl, {
      headers: { "User-Agent": "SkillHubRegistry/1.0" },
      cf: { cacheTtl: 3600, cacheEverything: true },
    } as RequestInit);
    if (!resp.ok) continue;
    const { text, truncated } = await readBoundedText(resp, 32 * 1024);
    const cleaned = redactInlineSecrets(stripFrontmatter(text));
    if (cleaned.length > 0) {
      return { filename, markdown: cleaned, truncated };
    }
  }
  return null;
}

// Supports /v1/skills/:id, /v1/skills/:id/readme, and /v1/skills/:id/versions/:sha (including URL-encoded owner/repo)
app.get("/v1/skills/*", async (c) => {
  if (!(await checkOptionalApiKey(c))) {
    return c.json({ error: { code: "http_401", message: "Invalid or revoked API key" } }, 401);
  }
  const rawRest = new URL(c.req.url).pathname.slice("/v1/skills/".length);
  if (!rawRest) {
    return c.json({ error: { code: "http_404", message: "Skill not found" } }, 404);
  }
  if (rawRest.endsWith("/readme")) {
    const skillId = decodeURIComponent(rawRest.slice(0, -"/readme".length));
    const detail = await getSkillDetail(c.env.DB, skillId);
    if (!detail) return c.json({ error: { code: "http_404", message: "Skill not found" } }, 404);
    const sha = detail.version?.commit_sha ?? "";
    const docs: Array<{ filename: string; markdown: string; truncated: boolean; source_url: string | null }> = [];
    if (detail.source === "github" && sha) {
      const [readmeDoc, skillDoc] = await Promise.all([
        fetchPinnedGitHubDoc(detail.source_id, sha, ["README.md", "readme.md", "Readme.md"]),
        fetchPinnedGitHubDoc(detail.source_id, sha, ["SKILL.md", "skill.md"]),
      ]);
      if (readmeDoc) {
        docs.push({
          ...readmeDoc,
          source_url: `https://github.com/${detail.source_id}/blob/${sha}/${readmeDoc.filename}`,
        });
      }
      if (skillDoc) {
        docs.push({
          ...skillDoc,
          source_url: `https://github.com/${detail.source_id}/blob/${sha}/${skillDoc.filename}`,
        });
      }
    }
    if (docs.length === 0) {
      const fallbackLines = [
        `# ${detail.name}`,
        "",
        detail.version?.summary || detail.description || "No README was found for this repository version.",
      ];
      if (detail.version?.permission_labels?.length) {
        fallbackLines.push("", "## Detected permissions", ...detail.version.permission_labels.map((p) => `- \`${p}\``));
      }
      if (detail.version?.declared_tools?.length) {
        fallbackLines.push("", "## Declared tools", ...detail.version.declared_tools.map((t) => `- \`${t}\``));
      }
      docs.push({
        filename: "OVERVIEW.md",
        markdown: fallbackLines.join("\n"),
        truncated: false,
        source_url: detail.homepage ?? null,
      });
    }
    c.header("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    return c.json({
      skill_id: detail.id,
      source: detail.source,
      source_id: detail.source_id,
      commit_sha: sha || null,
      docs,
    });
  }
  const marker = "/versions/";
  const idx = rawRest.lastIndexOf(marker);
  if (idx !== -1) {
    const skillId = decodeURIComponent(rawRest.slice(0, idx));
    const sha = decodeURIComponent(rawRest.slice(idx + marker.length));
    const report = await getVersionReport(c.env.DB, skillId, sha);
    if (!report) return c.json({ error: { code: "http_404", message: "Skill or version not found" } }, 404);
    c.header("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
    return c.json(report);
  }
  const skillId = decodeURIComponent(rawRest);
  const detail = await getSkillDetail(c.env.DB, skillId);
  if (!detail) return c.json({ error: { code: "http_404", message: "Skill not found" } }, 404);
  c.header("Cache-Control", "public, s-maxage=60, stale-while-revalidate=120");
  return c.json(detail);
});

const liveEvalSchema = z.object({
  skill_id: z.string().trim().min(1).max(200),
  prompt: z.string().trim().min(10).max(800),
  must_include: z.array(z.string().trim().max(80)).max(8).default([]),
});

const queueEvalSchema = z.object({
  skill_id: z.string().min(1).max(200),
});

const feedbackSchema = z.object({
  skill_id: z.string().min(1).max(200),
  outcome: z.enum(["worked", "partial", "failed"]),
  task_summary: z.string().max(240).optional().nullable(),
  agent: z.string().max(80).optional().nullable(),
});

app.get("/v1/eval/live/:skillId", async (c) => {
  const skill = await resolveSkillRow(c.env.DB, decodeURIComponent(c.req.param("skillId")));
  if (!skill) return c.json({ error: { code: "http_404", message: "Skill not found" } }, 404);
  const [evalsRes, fbRes] = await c.env.DB.batch([
    c.env.DB
      .prepare("select * from live_evals where skill_id = ?1 order by created_at desc limit 10")
      .bind(skill.id),
    c.env.DB
      .prepare("select outcome, count(*) as c from feedback where skill_id = ?1 group by outcome")
      .bind(skill.id),
  ]);
  const counts = { worked: 0, partial: 0, failed: 0 };
  for (const r of (fbRes.results ?? []) as Array<{ outcome: keyof typeof counts; c: number }>) {
    if (r.outcome in counts) counts[r.outcome] = Number(r.c);
  }
  const totalFb = counts.worked + counts.partial + counts.failed;
  return c.json({
    skill_id: skill.id,
    ai_enabled: Boolean(c.env.AI),
    evals: evalsRes.results ?? [],
    feedback: {
      ...counts,
      total: totalFb,
      success_rate: totalFb > 0 ? Math.round(((counts.worked + counts.partial * 0.5) / totalFb) * 100) : null,
    },
  });
});

app.post("/v1/eval/live", async (c) => {
  if (!c.env.AI) {
    return c.json({ error: { code: "ai_unavailable", message: "Cloudflare Workers AI binding is not configured." } }, 503);
  }
  const parsed = liveEvalSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: { code: "validation_error", message: "Provide skill_id and prompt (10-800 chars).", details: parsed.error.issues } }, 422);
  }
  const detail = await getSkillDetail(c.env.DB, parsed.data.skill_id);
  if (!detail) return c.json({ error: { code: "http_404", message: "Skill not found" } }, 404);

  const sha = detail.version?.commit_sha ?? "";
  let skillDoc = "";
  if (detail.source === "github" && sha) {
    const fetched =
      (await fetchPinnedGitHubDoc(detail.source_id, sha, ["SKILL.md", "skill.md"])) ||
      (await fetchPinnedGitHubDoc(detail.source_id, sha, ["README.md", "readme.md"]));
    if (fetched) skillDoc = fetched.markdown;
  }
  if (!skillDoc) {
    skillDoc = `${detail.name}\n\n${detail.version?.summary || detail.description || "No SKILL.md found."}`;
  }

  const res = await runLiveAbEval({
    db: c.env.DB,
    ai: c.env.AI,
    skillId: detail.id,
    versionId: detail.version?.id ?? null,
    commitSha: sha || null,
    skillName: detail.name,
    skillMarkdown: skillDoc,
    prompt: parsed.data.prompt,
    mustInclude: parsed.data.must_include,
  });
  if (!res.ok) {
    return c.json({ error: { code: `http_${res.status}`, message: res.message } }, res.status);
  }
  return c.json({ ok: true, eval: res.eval }, res.eval.cached ? 200 : 201);
});

app.post("/v1/eval/queue", async (c) => {
  const parsed = queueEvalSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: { code: "validation_error", message: "Invalid skill_id" } }, 422);
  }
  const detail = await getSkillDetail(c.env.DB, parsed.data.skill_id);
  if (!detail) return c.json({ error: { code: "http_404", message: "Skill not found" } }, 404);
  if (detail.version?.safety_grade === "red") {
    return c.json({ error: { code: "blocked_red", message: "Red-grade repositories are blocked from automated sandbox runs." } }, 403);
  }
  const sha = detail.version?.commit_sha ?? "head";
  const job = await enqueueJob(c.env.DB, {
    type: "run_tests",
    payload: {
      skill_id: detail.id,
      name: detail.name,
      source: detail.source,
      source_id: detail.source_id,
      commit_sha: sha,
      version_id: detail.version?.id ?? null,
    },
    dedupe_key: `run_tests:${detail.source}:${detail.source_id.toLowerCase()}:${sha}`,
    priority: 50,
  });
  return c.json(
    {
      accepted: true,
      deduplicated: job === null,
      job_id: job?.id ?? null,
      message: job
        ? "Queued for isolated Docker sandbox benchmark on GitHub Actions (--network=none, zero secrets)."
        : "This commit is already queued or benchmarked.",
    },
    202,
  );
});

app.post("/v1/feedback", async (c) => {
  const parsed = feedbackSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: { code: "validation_error", message: "Invalid feedback payload" } }, 422);
  }
  const skill = await resolveSkillRow(c.env.DB, parsed.data.skill_id);
  if (!skill) return c.json({ error: { code: "http_404", message: "Skill not found" } }, 404);

  const todayPrefix = new Date().toISOString().slice(0, 10);
  const countRow = await c.env.DB
    .prepare("select count(*) as c from feedback where created_at >= ?1")
    .bind(`${todayPrefix}T00:00:00.000Z`)
    .first<{ c: number }>();
  if (Number(countRow?.c ?? 0) >= 200) {
    return c.json({ error: { code: "http_429", message: "Daily feedback limit reached" } }, 429);
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await c.env.DB
    .prepare("insert into feedback (id, skill_id, outcome, task_summary, agent, created_at) values (?1, ?2, ?3, ?4, ?5, ?6)")
    .bind(id, skill.id, parsed.data.outcome, parsed.data.task_summary ?? null, parsed.data.agent ?? null, now)
    .run();
  return c.json({ ok: true, id, outcome: parsed.data.outcome }, 201);
});

app.post("/v1/submit", async (c) => {
  const parsed = submitSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: { code: "validation_error", message: "Invalid request payload", details: parsed.error.issues } }, 422);
  }
  const { source, kind, notes } = parsed.data;
  let sourceId = parsed.data.source_id.trim();
  if (source === "github") {
    const m = REPO_RE.exec(sourceId);
    if (!m) {
      return c.json({ error: { code: "validation_error", message: "Provide a valid GitHub repo slug (owner/repo) or URL." } }, 422);
    }
    sourceId = m[1];
  }
  const job = await enqueueJob(c.env.DB, {
    type: "fetch",
    payload: { source, source_id: sourceId, kind, notes: notes ?? null, submitted_by_user: true },
    dedupe_key: `fetch:${source}:${sourceId}`,
    priority: 30,
  });
  return c.json(
    {
      accepted: true,
      deduplicated: job === null,
      source,
      source_id: sourceId,
      job_id: job?.id ?? null,
      message: job ? "Queued for safe pinned-SHA fetch and static safety scan." : "This repository is already queued or indexed.",
    },
    202,
  );
});

app.post("/v1/claim", async (c) => {
  const parsed = claimSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: { code: "validation_error", message: "Invalid request payload", details: parsed.error.issues } }, 422);
  }
  const skill = await resolveSkillRow(c.env.DB, parsed.data.skill_id);
  if (!skill) return c.json({ error: { code: "http_404", message: "Skill not found in registry" } }, 404);

  const existingClaim = await c.env.DB
    .prepare(
      "select id, verification_token, status, created_at from claims where skill_id = ?1 and lower(github_username) = lower(?2) and status = 'pending' limit 1",
    )
    .bind(skill.id, parsed.data.github_username)
    .first<{ id: string; verification_token: string; status: string; created_at: string }>();

  const id = existingClaim?.id ?? crypto.randomUUID();
  const token = existingClaim?.verification_token ?? `skillhub-verify=${generateOpaqueToken()}`;
  const now = existingClaim?.created_at ?? new Date().toISOString();
  if (!existingClaim) {
    await c.env.DB
      .prepare(
        `insert into claims (id, skill_id, github_username, contact_email, verification_method, verification_token, status, notes, created_at)
         values (?1, ?2, ?3, ?4, ?5, ?6, 'pending', ?7, ?8)`,
      )
      .bind(
        id,
        skill.id,
        parsed.data.github_username,
        parsed.data.contact_email ?? null,
        parsed.data.verification_method,
        token,
        parsed.data.notes ?? null,
        now,
      )
      .run();
  }

  const instructions =
    parsed.data.verification_method === "repo_file"
      ? `Commit a file named \`.well-known/skillhub-verify.txt\` containing \`${token}\` to the repository default branch, then request verification.`
      : "Complete GitHub OAuth sign-in matching the repository owner account to verify this claim.";

  return c.json(
    {
      deduplicated: Boolean(existingClaim),
      claim: {
        id,
        skill_id: skill.id,
        github_username: parsed.data.github_username,
        verification_method: parsed.data.verification_method,
        verification_token: token,
        status: existingClaim?.status ?? "pending",
        created_at: now,
      },
      instructions,
    },
    existingClaim ? 200 : 201,
  );
});

app.post("/v1/takedown", async (c) => {
  const parsed = takedownSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: { code: "validation_error", message: "Invalid request payload", details: parsed.error.issues } }, 422);
  }
  const skill = await resolveSkillRow(c.env.DB, parsed.data.source_id);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const trail = [{ at: now, action: "opened", by: parsed.data.requester_email }];
  await c.env.DB
    .prepare(
      `insert into takedowns (id, skill_id, source_id, requester_name, requester_email, reason, status, audit_trail, created_at)
       values (?1, ?2, ?3, ?4, ?5, ?6, 'open', ?7, ?8)`,
    )
    .bind(
      id,
      skill?.id ?? null,
      parsed.data.source_id,
      parsed.data.requester_name,
      parsed.data.requester_email,
      parsed.data.reason,
      JSON.stringify(trail),
      now,
    )
    .run();

  return c.json(
    {
      takedown: { id, skill_id: skill?.id ?? null, source_id: parsed.data.source_id, status: "open", audit_trail: trail, created_at: now },
      message: "Takedown request recorded with an audit trail for maintainer review.",
    },
    201,
  );
});

app.post("/v1/findings/:findingId/replies", async (c) => {
  const parsed = replySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: { code: "validation_error", message: "Invalid request payload", details: parsed.error.issues } }, 422);
  }
  const findingId = c.req.param("findingId");
  const exists = await c.env.DB.prepare("select 1 from findings where id = ?1").bind(findingId).first();
  if (!exists) return c.json({ error: { code: "http_404", message: "Finding not found" } }, 404);

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await c.env.DB
    .prepare(
      "insert into finding_replies (id, finding_id, author_handle, body, verified_owner, created_at) values (?1, ?2, ?3, ?4, 0, ?5)",
    )
    .bind(id, findingId, parsed.data.author_handle, parsed.data.body.slice(0, 2000), now)
    .run();

  return c.json(
    { reply: { id, finding_id: findingId, author_handle: parsed.data.author_handle, body: parsed.data.body, verified_owner: false, created_at: now } },
    201,
  );
});

// ---------------- Worker routes (WORKER_API_TOKEN) ----------------

app.get("/v1/worker/known-versions", async (c) => {
  const auth = await verifyBearerSecret(c.req.header("authorization"), c.env.WORKER_API_TOKEN);
  if (!auth.ok) return c.json({ error: { code: `http_${auth.status}`, message: auth.message } }, auth.status);

  const { results } = await c.env.DB
    .prepare(
      `select s.source, s.source_id, s.stars, s.description, s.license, v.commit_sha, v.scanner_version, v.ruleset_version
       from skills s
       left join versions v on v.skill_id = s.id and v.commit_sha = s.latest_commit_sha`,
    )
    .all<{
      source: string;
      source_id: string;
      stars: number;
      description: string | null;
      license: string | null;
      commit_sha: string | null;
      scanner_version: string | null;
      ruleset_version: string | null;
    }>();

  const known: Record<
    string,
    {
      source_id: string;
      stars: number;
      has_description: boolean;
      has_license: boolean;
      commit_sha: string | null;
      scanner_version: string | null;
      ruleset_version: string | null;
    }
  > = {};
  for (const r of results ?? []) {
    known[`${r.source}:${r.source_id.toLowerCase()}`] = {
      source_id: r.source_id,
      stars: Number(r.stars ?? 0),
      has_description: Boolean(r.description && r.description.trim().length > 0),
      has_license: Boolean(r.license && r.license.trim().length > 0),
      commit_sha: r.commit_sha,
      scanner_version: r.scanner_version,
      ruleset_version: r.ruleset_version,
    };
  }
  return c.json({
    scanner_version: c.env.SCANNER_VERSION || "1.0.0",
    ruleset_version: c.env.RULESET_VERSION || "1.0.0",
    count: Object.keys(known).length,
    known,
  });
});

app.post("/v1/worker/auto-eval-next", async (c) => {
  const auth = await verifyBearerSecret(c.req.header("authorization"), c.env.WORKER_API_TOKEN);
  if (!auth.ok) return c.json({ error: { code: `http_${auth.status}`, message: auth.message } }, auth.status);
  if (!c.env.AI) return c.json({ done: true, reason: "ai_binding_missing" }, 200);

  // Pick top 1 active green (then yellow) GitHub skill with NO live_eval for its latest commit SHA
  const candidate = await c.env.DB
    .prepare(
      `select s.id, s.name, s.source, s.source_id, s.description, s.categories, s.stars,
              v.id as version_id, v.commit_sha, v.safety_grade, v.summary
       from skills s
       join versions v on v.skill_id = s.id and v.commit_sha = s.latest_commit_sha
       where s.status = 'active'
         and s.source = 'github'
         and v.safety_grade in ('green', 'yellow')
         and not exists (
           select 1 from live_evals le
           where le.skill_id = s.id and le.commit_sha = v.commit_sha and le.model = ?1
         )
       order by case v.safety_grade when 'green' then 0 else 1 end, s.stars desc
       limit 1`,
    )
    .bind(EVAL_MODEL)
    .first<{
      id: string;
      name: string;
      source: string;
      source_id: string;
      description: string | null;
      categories: string | null;
      stars: number;
      version_id: string;
      commit_sha: string;
      safety_grade: string;
      summary: string | null;
    }>();

  if (!candidate) return c.json({ ok: true, done: true, reason: "all_eligible_evaluated" });

  let cats: string[] = [];
  try {
    cats = JSON.parse(candidate.categories || "[]") as string[];
  } catch {
    cats = [];
  }
  const task = buildCategoryTask(candidate.name, cats);
  let skillDoc = "";
  const fetched =
    (await fetchPinnedGitHubDoc(candidate.source_id, candidate.commit_sha, ["SKILL.md", "skill.md"])) ||
    (await fetchPinnedGitHubDoc(candidate.source_id, candidate.commit_sha, ["README.md", "readme.md"]));
  skillDoc = fetched ? fetched.markdown : `${candidate.name}\n\n${candidate.summary || candidate.description || ""}`;

  const res = await runLiveAbEval({
    db: c.env.DB,
    ai: c.env.AI,
    skillId: candidate.id,
    versionId: candidate.version_id,
    commitSha: candidate.commit_sha,
    skillName: candidate.name,
    skillMarkdown: skillDoc,
    prompt: task.prompt,
    mustInclude: task.mustInclude,
    dailyCap: AUTO_EVAL_DAILY_CAP,
  });
  if (!res.ok) {
    return c.json({ ok: false, quota_paused: res.status === 429, message: res.message }, res.status);
  }

  // Record auto-eval score so AreaScoreBars & analyze_task populate automatically (marked low-confidence Auto-tested)
  const ev = res.eval;
  await saveTasksAndScores(
    c.env.DB,
    candidate.version_id,
    [
      {
        task_key: `auto-ai-${task.area}`,
        area: task.area,
        origin: "generated",
        prompt: task.prompt,
        fixtures: [],
        checks: task.mustInclude.map((t) => ({ type: "contains_text", text: t })),
      },
    ],
    [
      {
        area: task.area,
        pass_rate: ev.with_skill_score / 100,
        baseline_rate: ev.baseline_score / 100,
        lift: ev.lift_pts / 100,
        n_tasks: 1,
        n_runs: 1,
        consistency: 1,
        confidence: "low",
        label: "Auto-tested",
        agent: "skillhub-auto-ai",
        model: EVAL_MODEL,
      },
    ],
  );

  return c.json({
    ok: true,
    done: false,
    skill: candidate.name,
    source_id: candidate.source_id,
    area: task.area,
    winner: ev.winner,
    lift_pts: ev.lift_pts,
    cached: Boolean(ev.cached),
  });
});

app.post("/v1/worker/auto-triage-next", async (c) => {
  const auth = await verifyBearerSecret(c.req.header("authorization"), c.env.WORKER_API_TOKEN);
  if (!auth.ok) return c.json({ error: { code: `http_${auth.status}`, message: auth.message } }, auth.status);

  const todayPrefix = new Date().toISOString().slice(0, 10);
  const doneToday = await c.env.DB
    .prepare("select count(*) as c from versions where triaged_at >= ?1")
    .bind(`${todayPrefix}T00:00:00.000Z`)
    .first<{ c: number }>();
  if (Number(doneToday?.c ?? 0) >= AUTO_TRIAGE_DAILY_CAP) {
    return c.json({ ok: false, quota_paused: true, message: "Daily auto-triage cap reached." }, 429);
  }

  const candidate = await c.env.DB
    .prepare(
      `select s.id, s.name, s.source_id, v.id as version_id, v.safety_grade
       from skills s
       join versions v on v.skill_id = s.id and v.commit_sha = s.latest_commit_sha
       where s.status = 'active'
         and s.source = 'github'
         and s.source_id not like 'skillhub-demo/%'
         and v.safety_grade in ('red', 'yellow')
         and v.triaged_at is null
       order by s.stars desc
       limit 1`,
    )
    .first<{ id: string; name: string; source_id: string; version_id: string; safety_grade: string }>();

  if (!candidate) return c.json({ ok: true, done: true, reason: "all_flagged_triaged" });

  const findingsRes = await c.env.DB
    .prepare(
      `select rule_id, severity, file_path, line, snippet_redacted, message
       from findings where version_id = ?1
       order by case severity when 'critical' then 0 when 'high' then 1 when 'medium' then 2 else 3 end
       limit 12`,
    )
    .bind(candidate.version_id)
    .all<{
      rule_id: string;
      severity: string;
      file_path: string | null;
      line: number | null;
      snippet_redacted: string | null;
      message: string;
    }>();

  const result = await triageFindings({
    ai: c.env.AI,
    skillName: candidate.name,
    sourceId: candidate.source_id,
    findings: findingsRes.results ?? [],
  });
  const now = new Date().toISOString();
  await c.env.DB
    .prepare("update versions set triage_label = ?1, triage_reason = ?2, triage_model = ?3, triaged_at = ?4 where id = ?5")
    .bind(result.label, result.reason, result.model, now, candidate.version_id)
    .run();

  return c.json({
    ok: true,
    done: false,
    skill: candidate.name,
    source_id: candidate.source_id,
    safety_grade: candidate.safety_grade,
    triage_label: result.label,
    triage_model: result.model,
    triage_reason: result.reason,
  });
});

app.post("/v1/worker/auto-queue-sandbox", async (c) => {
  const auth = await verifyBearerSecret(c.req.header("authorization"), c.env.WORKER_API_TOKEN);
  if (!auth.ok) return c.json({ error: { code: `http_${auth.status}`, message: auth.message } }, auth.status);

  const raw = (await c.req.json().catch(() => ({}))) as { limit?: number };
  const limit = Math.min(30, Math.max(1, Number(raw.limit ?? 20) || 20));

  const { results } = await c.env.DB
    .prepare(
      `select s.id, s.name, s.source, s.source_id, v.id as version_id, v.commit_sha
       from skills s
       join versions v on v.skill_id = s.id and v.commit_sha = s.latest_commit_sha
       where s.status = 'active'
         and s.source = 'github'
         and s.source_id not like 'skillhub-demo/%'
         and v.safety_grade in ('green', 'yellow')
         and not exists (
           select 1 from scores sc where sc.version_id = v.id and sc.model = 'docker-sandbox-v1'
         )
       order by case v.safety_grade when 'green' then 0 else 1 end, s.stars desc
       limit ?1`,
    )
    .bind(limit)
    .all<{ id: string; name: string; source: string; source_id: string; version_id: string; commit_sha: string }>();

  let queued = 0;
  for (const r of results ?? []) {
    const job = await enqueueJob(c.env.DB, {
      type: "run_tests",
      payload: {
        skill_id: r.id,
        name: r.name,
        source: r.source,
        source_id: r.source_id,
        commit_sha: r.commit_sha,
        version_id: r.version_id,
      },
      dedupe_key: `run_tests:${r.source}:${r.source_id.toLowerCase()}:${r.commit_sha}`,
      priority: 60,
    });
    if (job) queued += 1;
  }
  return c.json({ ok: true, candidates: (results ?? []).length, queued });
});

app.post("/v1/worker/claim", async (c) => {
  const auth = await verifyBearerSecret(c.req.header("authorization"), c.env.WORKER_API_TOKEN);
  if (!auth.ok) return c.json({ error: { code: `http_${auth.status}`, message: auth.message } }, auth.status);

  const parsed = workerClaimSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: { code: "validation_error", message: "Invalid payload" } }, 422);
  await reapExpiredLeases(c.env.DB);
  const job = await claimJob(c.env.DB, parsed.data.worker_id, parsed.data.job_types, parsed.data.lease_seconds);
  return c.json({ job });
});

const updateMetaSchema = z.object({
  items: z
    .array(
      z.object({
        source: z.string().default("github"),
        source_id: z.string().min(1).max(200),
        stars: z.number().int().min(0),
        description: z.string().max(2000).optional().nullable(),
        license: z.string().max(80).optional().nullable(),
        homepage: z.string().max(300).optional().nullable(),
      }),
    )
    .min(1)
    .max(100),
});

app.post("/v1/worker/update-metadata", async (c) => {
  const auth = await verifyBearerSecret(c.req.header("authorization"), c.env.WORKER_API_TOKEN);
  if (!auth.ok) return c.json({ error: { code: `http_${auth.status}`, message: auth.message } }, auth.status);

  const parsed = updateMetaSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: { code: "validation_error", message: "Invalid metadata payload", details: parsed.error.issues } }, 422);
  }
  const now = new Date().toISOString();
  const stmts = parsed.data.items.map((item) =>
    c.env.DB
      .prepare(
        `update skills set
           stars = case when ?3 > 0 then ?3 else stars end,
           description = coalesce(nullif(?4, ''), description),
           license = coalesce(nullif(?5, ''), license),
           homepage = coalesce(nullif(?6, ''), homepage),
           updated_at = ?7
         where source = ?1 and lower(source_id) = lower(?2)`,
      )
      .bind(
        item.source,
        item.source_id,
        item.stars,
        item.description ?? null,
        item.license ?? null,
        item.homepage ?? null,
        now,
      ),
  );
  const results = await c.env.DB.batch(stmts);
  const updated = results.reduce((sum, r) => sum + Number(r.meta.changes ?? 0), 0);
  return c.json({ ok: true, updated });
});

app.post("/v1/admin/dedupe-skills", async (c) => {
  const auth = await verifyBearerSecret(c.req.header("authorization"), c.env.ADMIN_API_TOKEN);
  if (!auth.ok) return c.json({ error: { code: `http_${auth.status}`, message: auth.message } }, auth.status);
  const result = await dedupeSkills(c.env.DB);
  return c.json({ ok: true, ...result });
});

app.post("/v1/worker/ingest", async (c) => {
  const auth = await verifyBearerSecret(c.req.header("authorization"), c.env.WORKER_API_TOKEN);
  if (!auth.ok) return c.json({ error: { code: `http_${auth.status}`, message: auth.message } }, auth.status);

  const parsed = ingestSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: { code: "validation_error", message: "Invalid scan payload", details: parsed.error.issues } }, 422);
  }
  const result = await ingestScanPayload(c.env.DB, parsed.data);
  return c.json({ ok: true, ...result }, 201);
});

app.post("/v1/worker/jobs/:jobId/heartbeat", async (c) => {
  const auth = await verifyBearerSecret(c.req.header("authorization"), c.env.WORKER_API_TOKEN);
  if (!auth.ok) return c.json({ error: { code: `http_${auth.status}`, message: auth.message } }, auth.status);

  const parsed = workerHeartbeatSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: { code: "validation_error", message: "Invalid payload" } }, 422);
  const jobId = Number(c.req.param("jobId"));
  const leaseUntil = new Date(Date.now() + parsed.data.lease_seconds * 1000).toISOString();
  const res = await c.env.DB
    .prepare("update jobs set lease_until = ?1, updated_at = ?2 where id = ?3 and locked_by = ?4 and state = 'running'")
    .bind(leaseUntil, new Date().toISOString(), jobId, parsed.data.worker_id)
    .run();
  if (!res.meta.changes) {
    return c.json({ error: { code: "http_409", message: "Job lease lost or not owned by this worker" } }, 409);
  }
  return c.json({ ok: true });
});

app.post("/v1/worker/jobs/:jobId/complete", async (c) => {
  const auth = await verifyBearerSecret(c.req.header("authorization"), c.env.WORKER_API_TOKEN);
  if (!auth.ok) return c.json({ error: { code: `http_${auth.status}`, message: auth.message } }, auth.status);

  const parsed = workerCompleteSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: { code: "validation_error", message: "Invalid payload" } }, 422);
  const jobId = Number(c.req.param("jobId"));
  const job = await c.env.DB.prepare("select payload from jobs where id = ?1").bind(jobId).first<{ payload: string }>();
  if (job) {
    const payload = JSON.parse(job.payload || "{}") as { version_id?: string };
    if (payload.version_id) {
      if (parsed.data.summary) {
        await c.env.DB
          .prepare("update versions set summary = ?1 where id = ?2")
          .bind(parsed.data.summary.slice(0, 500), payload.version_id)
          .run();
      }
      if (parsed.data.tasks.length > 0 || parsed.data.scores.length > 0) {
        await saveTasksAndScores(c.env.DB, payload.version_id, parsed.data.tasks, parsed.data.scores);
      }
    }
  }
  await c.env.DB
    .prepare("update jobs set state = 'done', lease_until = null, locked_by = null, updated_at = ?1 where id = ?2 and locked_by = ?3")
    .bind(new Date().toISOString(), jobId, parsed.data.worker_id)
    .run();
  return c.json({ ok: true, job_id: jobId });
});

app.post("/v1/worker/jobs/:jobId/fail", async (c) => {
  const auth = await verifyBearerSecret(c.req.header("authorization"), c.env.WORKER_API_TOKEN);
  if (!auth.ok) return c.json({ error: { code: `http_${auth.status}`, message: auth.message } }, auth.status);

  const parsed = workerFailSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: { code: "validation_error", message: "Invalid payload" } }, 422);
  const jobId = Number(c.req.param("jobId"));
  const row = await c.env.DB
    .prepare("select attempts, max_attempts from jobs where id = ?1")
    .bind(jobId)
    .first<{ attempts: number; max_attempts: number }>();
  if (!row) return c.json({ ok: true, next_state: "missing" });

  const now = new Date().toISOString();
  if (row.attempts >= row.max_attempts) {
    await c.env.DB
      .prepare("update jobs set state = 'dead', last_error = ?1, lease_until = null, locked_by = null, updated_at = ?2 where id = ?3 and locked_by = ?4")
      .bind(parsed.data.error.slice(0, 1000), now, jobId, parsed.data.worker_id)
      .run();
    return c.json({ ok: true, next_state: "dead" });
  }
  const delaySec = Math.min(3600, 15 * 2 ** Math.max(0, row.attempts - 1));
  const runAfter = new Date(Date.now() + delaySec * 1000).toISOString();
  await c.env.DB
    .prepare("update jobs set state = 'queued', last_error = ?1, run_after = ?2, lease_until = null, locked_by = null, updated_at = ?3 where id = ?4 and locked_by = ?5")
    .bind(parsed.data.error.slice(0, 1000), runAfter, now, jobId, parsed.data.worker_id)
    .run();
  return c.json({ ok: true, next_state: "queued" });
});

// ---------------- Admin routes (ADMIN_API_TOKEN) ----------------

app.get("/v1/admin/jobs", async (c) => {
  const auth = await verifyBearerSecret(c.req.header("authorization"), c.env.ADMIN_API_TOKEN);
  if (!auth.ok) return c.json({ error: { code: `http_${auth.status}`, message: auth.message } }, auth.status);

  const state = c.req.query("state") ?? "";
  const limit = Math.min(200, Math.max(1, Number(c.req.query("limit") ?? 50) || 50));
  const res = state
    ? await c.env.DB.prepare("select * from jobs where state = ?1 order by id desc limit ?2").bind(state, limit).all()
    : await c.env.DB.prepare("select * from jobs order by id desc limit ?1").bind(limit).all();
  return c.json({
    items: (res.results ?? []).map((r) => ({
      ...r,
      payload: JSON.parse(String((r as Record<string, unknown>).payload || "{}")),
    })),
  });
});

app.post("/v1/admin/jobs/retry", async (c) => {
  const auth = await verifyBearerSecret(c.req.header("authorization"), c.env.ADMIN_API_TOKEN);
  if (!auth.ok) return c.json({ error: { code: `http_${auth.status}`, message: auth.message } }, auth.status);

  const parsed = adminRetrySchema.safeParse(await c.req.json().catch(() => ({})));
  const now = new Date().toISOString();
  const res =
    parsed.success && parsed.data.job_id !== undefined && parsed.data.job_id !== null
      ? await c.env.DB
          .prepare("update jobs set state = 'queued', attempts = 0, run_after = ?1, lease_until = null, locked_by = null, updated_at = ?1 where id = ?2 and state in ('dead', 'failed')")
          .bind(now, parsed.data.job_id)
          .run()
      : await c.env.DB
          .prepare("update jobs set state = 'queued', attempts = 0, run_after = ?1, lease_until = null, locked_by = null, updated_at = ?1 where state in ('dead', 'failed')")
          .bind(now)
          .run();
  return c.json({ requeued: Number(res.meta.changes ?? 0) });
});

app.post("/v1/admin/requeue-outdated", async (c) => {
  const auth = await verifyBearerSecret(c.req.header("authorization"), c.env.ADMIN_API_TOKEN);
  if (!auth.ok) return c.json({ error: { code: `http_${auth.status}`, message: auth.message } }, auth.status);

  const sv = c.env.SCANNER_VERSION || "1.0.0";
  const rv = c.env.RULESET_VERSION || "1.0.0";
  const { results } = await c.env.DB
    .prepare(
      `select s.source, s.source_id, v.commit_sha
       from versions v join skills s on s.id = v.skill_id
       where s.status = 'active' and (v.scanner_version != ?1 or v.ruleset_version != ?2)`,
    )
    .bind(sv, rv)
    .all<{ source: string; source_id: string; commit_sha: string }>();
  let requeued = 0;
  for (const r of results ?? []) {
    const j = await enqueueJob(c.env.DB, {
      type: "fetch",
      payload: { source: r.source, source_id: r.source_id, commit_sha: r.commit_sha },
      dedupe_key: `fetch:${r.source}:${r.source_id}:${r.commit_sha}:${sv}:${rv}`,
    });
    if (j) requeued += 1;
  }
  return c.json({ requeued, scanner_version: sv, ruleset_version: rv });
});

app.get("/v1/admin/takedowns", async (c) => {
  const auth = await verifyBearerSecret(c.req.header("authorization"), c.env.ADMIN_API_TOKEN);
  if (!auth.ok) return c.json({ error: { code: `http_${auth.status}`, message: auth.message } }, auth.status);

  const res = await c.env.DB.prepare("select * from takedowns order by created_at desc").all();
  return c.json({
    items: (res.results ?? []).map((r) => ({
      ...r,
      audit_trail: JSON.parse(String((r as Record<string, unknown>).audit_trail || "[]")),
    })),
  });
});

app.post("/v1/admin/skills/*/status", async (c) => {
  const auth = await verifyBearerSecret(c.req.header("authorization"), c.env.ADMIN_API_TOKEN);
  if (!auth.ok) return c.json({ error: { code: `http_${auth.status}`, message: auth.message } }, auth.status);

  const parsed = adminStatusSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: { code: "validation_error", message: "Invalid payload" } }, 422);

  const rawPath = new URL(c.req.url).pathname;
  const skillId = decodeURIComponent(rawPath.slice("/v1/admin/skills/".length, -"/status".length));
  const skill = await resolveSkillRow(c.env.DB, skillId);
  if (!skill) return c.json({ error: { code: "http_404", message: "Skill not found" } }, 404);

  await c.env.DB
    .prepare("update skills set status = ?1, status_reason = ?2, updated_at = ?3 where id = ?4")
    .bind(parsed.data.status, parsed.data.reason, new Date().toISOString(), skill.id)
    .run();
  return c.json({ skill: { ...skill, status: parsed.data.status, status_reason: parsed.data.reason } });
});

const GENERIC_SKILL_NAMES = new Set([
  "image", "images", "document", "docs", "doc", "pdf", "data", "code", "skill", "skills",
  "agent", "agents", "helper", "tool", "tools", "main", "index", "app", "api", "web",
  "ui", "ux", "test", "tests", "search", "memory", "git", "github", "video", "audio",
  "design", "review", "optimize", "server", "mcp", "default", "unnamed-skill", "claude",
  "codex", "cursor", "setup", "init", "build", "run", "utils", "common", "core", "general",
  "workflow", "guide", "assistant", "bot", "chat",
]);

app.post("/v1/admin/normalize-titles", async (c) => {
  const auth = await verifyBearerSecret(c.req.header("authorization"), c.env.ADMIN_API_TOKEN);
  if (!auth.ok) return c.json({ error: { code: `http_${auth.status}`, message: auth.message } }, auth.status);

  const { results } = await c.env.DB
    .prepare("select id, source, source_id, name from skills where source = 'github'")
    .all<{ id: string; source: string; source_id: string; name: string }>();

  const updates: D1PreparedStatement[] = [];
  const renamed: Array<{ from: string; to: string; source_id: string }> = [];
  for (const r of results ?? []) {
    const repoName = r.source_id.split("/")[1] || "";
    if (!repoName || r.source_id.toLowerCase().startsWith("skillhub-demo/")) continue;
    const low = r.name.trim().toLowerCase();
    if (GENERIC_SKILL_NAMES.has(low) || low.length < 4) {
      if (repoName.toLowerCase() !== low) {
        renamed.push({ from: r.name, to: repoName, source_id: r.source_id });
        updates.push(c.env.DB.prepare("update skills set name = ?1 where id = ?2").bind(repoName, r.id));
      }
    }
  }
  for (let i = 0; i < updates.length; i += 50) {
    await c.env.DB.batch(updates.slice(i, i + 50));
  }
  return c.json({ ok: true, renamed_count: renamed.length, renamed: renamed.slice(0, 50) });
});

app.post("/v1/admin/backfill-categories", async (c) => {
  const auth = await verifyBearerSecret(c.req.header("authorization"), c.env.ADMIN_API_TOKEN);
  if (!auth.ok) return c.json({ error: { code: `http_${auth.status}`, message: auth.message } }, auth.status);

  const { results } = await c.env.DB
    .prepare(
      `select s.id, s.name, s.source_id, s.description, v.summary, v.declared_tools
       from skills s
       left join versions v on v.skill_id = s.id and v.commit_sha = s.latest_commit_sha`,
    )
    .all<{
      id: string;
      name: string;
      source_id: string;
      description: string | null;
      summary: string | null;
      declared_tools: string | null;
    }>();

  const rows = results ?? [];
  const counts: Record<string, number> = {};
  const chunkSize = 50;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const batch = rows.slice(i, i + chunkSize).map((r) => {
      let tools: string[] = [];
      try {
        tools = JSON.parse(r.declared_tools || "[]") as string[];
      } catch {
        tools = [];
      }
      const cats = classifyCategories({
        name: r.name,
        source_id: r.source_id,
        description: r.description,
        summary: r.summary,
        declared_tools: tools,
      });
      for (const cat of cats) counts[cat] = (counts[cat] ?? 0) + 1;
      return c.env.DB.prepare("update skills set categories = ?1 where id = ?2").bind(JSON.stringify(cats), r.id);
    });
    if (batch.length > 0) await c.env.DB.batch(batch);
  }
  return c.json({ updated: rows.length, categories: counts });
});

app.post("/v1/admin/api-keys", async (c) => {
  const auth = await verifyBearerSecret(c.req.header("authorization"), c.env.ADMIN_API_TOKEN);
  if (!auth.ok) return c.json({ error: { code: `http_${auth.status}`, message: auth.message } }, auth.status);

  const parsed = adminApiKeySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: { code: "validation_error", message: "Invalid payload" } }, 422);

  const rawKey = generateOpaqueToken("sh_");
  const keyHash = await hashApiKey(rawKey, c.env.API_KEY_PEPPER ?? "");
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await c.env.DB
    .prepare(
      "insert into api_keys (id, key_hash, key_prefix, owner, tier, rate_limit_per_min, revoked, created_at) values (?1, ?2, ?3, ?4, ?5, ?6, 0, ?7)",
    )
    .bind(id, keyHash, rawKey.slice(0, 10), parsed.data.owner, parsed.data.tier, parsed.data.rate_limit_per_min, now)
    .run();

  return c.json({
    api_key: rawKey,
    record: { id, key_prefix: rawKey.slice(0, 10), owner: parsed.data.owner, tier: parsed.data.tier, rate_limit_per_min: parsed.data.rate_limit_per_min, revoked: false, created_at: now },
    warning: "Store this key now; SkillHub only stores its SHA-256 hash and cannot show it again.",
  });
});

export default app;
