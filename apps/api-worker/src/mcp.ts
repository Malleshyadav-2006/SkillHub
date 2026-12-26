/**
 * Stateless Streamable HTTP MCP Server (JSON-RPC 2.0) hosted at POST /mcp.
 * Lets Claude Code, Cursor, Antigravity, Windsurf, and Cline analyze any task and
 * pick the safest, highest-accuracy verified skill with explainable reasoning.
 */

import { CATEGORY_LABELS } from "./categorizer";
import { getSkillDetail, getStats, recommendSkills, searchSkills, type SkillCardPayload } from "./db";

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

const PROTOCOL_VERSION = "2025-03-26";

const MCP_TOOLS = [
  {
    name: "analyze_task",
    description:
      "PRIMARY TOOL FOR AGENTS: Given a user task in natural language, analyze the intent, expand domain synonyms, detect matching categories, and pick the #1 safest & highest-accuracy verified skill/MCP server with explainable `why_picked` evidence and runners-up. Red-grade skills are strictly excluded.",
    inputSchema: {
      type: "object",
      required: ["task"],
      properties: {
        task: { type: "string", description: "Full natural-language task description from the user" },
        min_safety: { type: "string", enum: ["green", "yellow"], default: "green" },
        limit: { type: "integer", minimum: 1, maximum: 8, default: 3 },
      },
    },
  },
  {
    name: "recommend_skills",
    description:
      "Recommend the best NON-RED skills/MCP servers for a coding or creative task. Ranked by task relevance, category match, synonym expansion, safety grade, benchmark lift, and GitHub stars — includes `match_score` and `why_picked`.",
    inputSchema: {
      type: "object",
      required: ["task_description"],
      properties: {
        task_description: { type: "string", description: "What task you need help with" },
        category: { type: "string", description: "Optional category slug filter" },
        min_safety: { type: "string", enum: ["green", "yellow"], default: "yellow" },
        limit: { type: "integer", minimum: 1, maximum: 10, default: 5 },
      },
    },
  },
  {
    name: "search_skills",
    description:
      "Search SkillHub for AI agent skills and MCP servers. Returns compact summaries with safety grades, categories, permissions, and pinned SHAs.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Keywords, e.g. 'ffmpeg video', 'godot', 'code review', 'postgres'" },
        category: { type: "string", description: "Optional category slug (call list_categories to inspect all slugs)" },
        area: { type: "string", description: "Optional benchmark task area filter" },
        min_safety: { type: "string", enum: ["green", "yellow", "red"], description: "Maximum risk grade allowed" },
        limit: { type: "integer", minimum: 1, maximum: 15, default: 8 },
      },
    },
  },
  {
    name: "get_skill_report",
    description:
      "Fetch the safety and performance report for a single skill or MCP server (score, grade, categories, permissions, redacted findings, benchmark lift, confidence, pinned SHA).",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string", description: "Skill UUID, name, or owner/repo slug" },
      },
    },
  },
  {
    name: "install_plan",
    description:
      "Return pinned-SHA, hash-verified install steps for a skill. Blocks red-grade versions by default. NEVER auto-install; always get explicit user approval first.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string", description: "Skill UUID, name, or owner/repo slug" },
      },
    },
  },
  {
    name: "list_categories",
    description: "List all 22+ indexed SkillHub categories with labels and active item counts.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
];

function compactSkill(item: SkillCardPayload) {
  const ver = item.version;
  return {
    id: item.id,
    name: item.name,
    source_id: item.source_id,
    kind: item.kind,
    categories: item.categories,
    safety_grade: ver?.safety_grade ?? "unscanned",
    safety_score: ver?.safety_score ?? null,
    permissions: ver?.permission_labels ?? [],
    summary: ver?.summary ?? item.description,
    stars: item.stars,
    overall_pass_pct: ver?.performance.overall ?? null,
    overall_lift_pct: ver?.performance.overall_lift ?? null,
    confidence: ver?.performance.confidence ?? "untested",
    tested_with: ver?.performance.tested_with ?? "not yet evaluated",
    pinned_sha: ver?.commit_sha ?? null,
    report_url: `https://skillhub-web.malleshyadav49712.workers.dev/skills/${encodeURIComponent(item.name)}`,
  };
}

function rpcResult(id: string | number | null | undefined, result: unknown) {
  return { jsonrpc: "2.0", id: id ?? null, result };
}

function rpcError(id: string | number | null | undefined, code: number, message: string) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

function textContent(payload: unknown) {
  return {
    content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
  };
}

export async function handleMcpRequest(db: D1Database, body: unknown) {
  const req = body as JsonRpcRequest;
  if (!req || typeof req !== "object" || typeof req.method !== "string") {
    return { status: 400, payload: rpcError(null, -32600, "Invalid JSON-RPC request") };
  }

  if (req.method === "notifications/initialized" || (req.id === undefined && req.method.startsWith("notifications/"))) {
    return { status: 202, payload: null };
  }

  if (req.method === "initialize") {
    return {
      status: 200,
      payload: rpcResult(req.id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "skillhub", version: "1.2.0" },
        instructions:
          "When given a user task, call `analyze_task` first to identify categories, rank safe skills by relevance/safety/benchmarks/stars, and inspect `why_picked`. Never recommend red-grade versions. Always call `install_plan` and get explicit user approval before installing anything.",
      }),
    };
  }

  if (req.method === "ping") {
    return { status: 200, payload: rpcResult(req.id, {}) };
  }

  if (req.method === "tools/list") {
    return { status: 200, payload: rpcResult(req.id, { tools: MCP_TOOLS }) };
  }

  if (req.method === "tools/call") {
    const toolName = String(req.params?.name ?? "");
    const args = (req.params?.arguments ?? {}) as Record<string, unknown>;

    try {
      if (toolName === "analyze_task" || toolName === "recommend_skills") {
        const task = String(args.task ?? args.task_description ?? "").trim();
        if (!task) {
          return { status: 200, payload: rpcError(req.id, -32602, "Missing required argument: task / task_description") };
        }
        const defaultSafety = toolName === "analyze_task" ? "green" : "yellow";
        const minSafety = args.min_safety === "green" || args.min_safety === "yellow" ? args.min_safety : defaultSafety;
        const limit = Math.min(10, Math.max(1, Number(args.limit ?? 3) || 3));
        const res = await recommendSkills(db, {
          task,
          category: String(args.category ?? ""),
          min_safety: minSafety,
          limit,
        });
        const ranked = res.items.map((r) => ({
          ...compactSkill(r.card),
          match_score: r.match_score,
          matched_terms: r.matched_terms,
          matched_categories: r.matched_categories,
          confidence_level: r.confidence_level,
          why_picked: r.why_picked,
        }));
        return {
          status: 200,
          payload: rpcResult(
            req.id,
            textContent({
              policy: "Red-grade skills are never recommended. Always call install_plan and get user approval before installing.",
              task_analysis: res.analysis,
              top_pick: ranked[0] ?? null,
              alternatives_count: res.alternatives_count,
              items: ranked,
            }),
          ),
        };
      }

      if (toolName === "search_skills") {
        const res = await searchSkills(db, {
          q: String(args.query ?? ""),
          category: String(args.category ?? ""),
          area: String(args.area ?? ""),
          min_safety: String(args.min_safety ?? ""),
          limit: Math.min(15, Math.max(1, Number(args.limit ?? 8) || 8)),
        });
        return {
          status: 200,
          payload: rpcResult(req.id, textContent({ total: res.total, items: res.items.map(compactSkill) })),
        };
      }

      if (toolName === "get_skill_report") {
        const id = String(args.id ?? "").trim();
        if (!id) return { status: 200, payload: rpcError(req.id, -32602, "Missing required argument: id") };
        const detail = await getSkillDetail(db, id);
        if (!detail) return { status: 200, payload: rpcError(req.id, -32004, `Skill not found: ${id}`) };
        return {
          status: 200,
          payload: rpcResult(
            req.id,
            textContent({
              ...compactSkill(detail),
              license: detail.license,
              homepage: detail.homepage,
              ruleset_version: detail.version?.ruleset_version,
              finding_count: detail.finding_count,
              top_findings: (detail.findings ?? []).slice(0, 15).map((f) => ({
                severity: f.severity,
                rule_id: f.rule_id,
                file_path: f.file_path,
                line: f.line,
                message: f.message,
              })),
              areas: detail.version?.performance.areas ?? {},
              tree_hash: detail.version?.tree_hash ?? null,
            }),
          ),
        };
      }

      if (toolName === "install_plan") {
        const id = String(args.id ?? "").trim();
        if (!id) return { status: 200, payload: rpcError(req.id, -32602, "Missing required argument: id") };
        const report = await getSkillDetail(db, id);
        if (!report) return { status: 200, payload: rpcError(req.id, -32004, `Skill not found: ${id}`) };
        const grade = report.version?.safety_grade ?? "red";
        const sha = report.version?.commit_sha ?? "UNKNOWN";
        const treeHash = report.version?.tree_hash ?? "UNKNOWN";
        if (grade === "red") {
          return {
            status: 200,
            payload: rpcResult(
              req.id,
              textContent({
                allowed_by_default: false,
                requires_user_approval: true,
                auto_install: false,
                safety_grade: grade,
                safety_score: report.version?.safety_score ?? null,
                warning:
                  "Flagged RED by automated static rules. Do NOT recommend or install unless the user explicitly inspects findings and overrides.",
                steps: [],
              }),
            ),
          };
        }
        const flag = grade === "yellow" ? " --allow-grade yellow" : "";
        return {
          status: 200,
          payload: rpcResult(
            req.id,
            textContent({
              allowed_by_default: true,
              requires_user_approval: true,
              auto_install: false,
              safety_grade: grade,
              safety_score: report.version?.safety_score ?? null,
              permissions: report.version?.permission_labels ?? [],
              pinned_sha: sha,
              expected_tree_hash: treeHash,
              confidence: report.version?.performance.confidence ?? "untested",
              tested_with: report.version?.performance.tested_with ?? "not yet evaluated",
              prompt_for_user: `Approve installing ${report.name} (${report.source_id}) pinned at ${sha.slice(0, 12)}? Grade: ${grade.toUpperCase()} (${report.version?.safety_score ?? "?"}/100).`,
              steps: [
                `Inspect report: https://skillhub-web.malleshyadav49712.workers.dev/skills/${encodeURIComponent(report.name)}`,
                `After user approval: skillhub install ${report.name}${flag}`,
                `Verify SHA-256 tree_hash matches ${treeHash.slice(0, 16)}...`,
              ],
            }),
          ),
        };
      }

      if (toolName === "list_categories") {
        const stats = await getStats(db);
        const categories = Object.entries(stats.categories ?? {})
          .sort((a, b) => b[1] - a[1])
          .map(([slug, count]) => ({ slug, label: CATEGORY_LABELS[slug] ?? slug, count }));
        return {
          status: 200,
          payload: rpcResult(req.id, textContent({ total_skills: stats.total_skills, categories })),
        };
      }

      return { status: 200, payload: rpcError(req.id, -32601, `Unknown tool: ${toolName}`) };
    } catch (err) {
      return {
        status: 200,
        payload: rpcError(req.id, -32000, err instanceof Error ? err.message : String(err)),
      };
    }
  }

  return { status: 200, payload: rpcError(req.id, -32601, `Method not found: ${req.method}`) };
}

export const MCP_INFO = {
  name: "skillhub-mcp",
  version: "1.2.0",
  transport: "streamable-http",
  endpoint: "/mcp",
  protocol_version: PROTOCOL_VERSION,
  tools: MCP_TOOLS.map((t) => t.name),
};
