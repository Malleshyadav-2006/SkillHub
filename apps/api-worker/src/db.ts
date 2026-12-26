/**
 * D1 data-access repository mirroring services/common/db.py for full API parity.
 * All queries are parameterized — zero string interpolation of untrusted inputs.
 */

import { classifyCategories } from "./categorizer";

const GRADE_RANK: Record<string, number> = { green: 0, yellow: 1, red: 2 };
const CONFIDENCE_RANK: Record<string, number> = { low: 0, medium: 1, high: 2 };

export interface SkillRow {
  id: string;
  source: string;
  source_id: string;
  kind: "skill" | "mcp_server";
  name: string;
  description: string | null;
  license: string | null;
  homepage: string | null;
  stars: number;
  categories?: string | null;
  status: string;
  status_reason: string | null;
  latest_commit_sha: string | null;
  first_seen_at: string;
  updated_at: string;
}

export interface VersionRow {
  id: string;
  skill_id: string;
  commit_sha: string;
  tag: string | null;
  tree_hash: string | null;
  snapshot_key: string | null;
  size_bytes: number;
  file_count: number;
  declared_tools: string;
  scanner_version: string | null;
  ruleset_version: string | null;
  safety_score: number | null;
  safety_grade: "green" | "yellow" | "red" | null;
  permissions: string;
  summary: string | null;
  grade_regression: number;
  previous_grade: "green" | "yellow" | "red" | null;
  scanned_at: string | null;
  created_at: string;
}

export interface ScoreRow {
  id: string;
  version_id: string;
  area: string;
  pass_rate: number;
  baseline_rate: number;
  lift: number;
  n_tasks: number;
  n_runs: number;
  consistency: number;
  confidence: "low" | "medium" | "high";
  label: string;
  agent: string | null;
  model: string;
  evaluated_at: string;
}

export interface FindingRow {
  id: string;
  version_id: string;
  rule_id: string;
  category: string | null;
  severity: string;
  file_path: string | null;
  line: number | null;
  snippet_redacted: string | null;
  message: string;
  created_at: string;
}

export interface FindingReplyRow {
  id: string;
  finding_id: string;
  author_handle: string;
  body: string;
  verified_owner: number;
  created_at: string;
}

export interface JobRow {
  id: number;
  type: string;
  payload: string;
  dedupe_key: string | null;
  priority: number;
  state: string;
  attempts: number;
  max_attempts: number;
  run_after: string;
  lease_until: string | null;
  locked_by: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function nowIso(): string {
  return new Date().toISOString();
}

function futureIso(seconds: number): string {
  return new Date(Date.now() + seconds * 1000).toISOString();
}

function formatVersionSummary(ver: VersionRow, scores: ScoreRow[]) {
  const permissions = parseJson<Record<string, boolean>>(ver.permissions, {});
  const permissionLabels = Object.entries(permissions)
    .filter(([, enabled]) => Boolean(enabled))
    .map(([k]) => k);

  const totalTasks = scores.reduce((acc, s) => acc + Number(s.n_tasks || 0), 0);
  const overall =
    totalTasks > 0
      ? Number(((scores.reduce((acc, s) => acc + Number(s.pass_rate) * Number(s.n_tasks), 0) / totalTasks) * 100).toFixed(1))
      : null;
  const overallLift =
    totalTasks > 0
      ? Number(((scores.reduce((acc, s) => acc + Number(s.lift) * Number(s.n_tasks), 0) / totalTasks) * 100).toFixed(1))
      : null;

  const areas: Record<string, Record<string, unknown>> = {};
  for (const s of scores) {
    areas[s.area] = {
      pass_rate: Number(Number(s.pass_rate).toFixed(3)),
      baseline_rate: Number(Number(s.baseline_rate).toFixed(3)),
      lift: Number(Number(s.lift).toFixed(3)),
      n_tasks: Number(s.n_tasks),
      n_runs: Number(s.n_runs),
      consistency: Number(Number(s.consistency).toFixed(3)),
      confidence: s.confidence,
      label: s.label || "Auto-tested",
      agent: s.agent || "skillhub-eval",
      model: s.model,
    };
  }

  let lowestConf: string | null = null;
  if (scores.length > 0) {
    lowestConf = scores.reduce((min, s) =>
      (CONFIDENCE_RANK[s.confidence] ?? 0) < (CONFIDENCE_RANK[min.confidence] ?? 0) ? s : min,
    ).confidence;
  }

  const testedWith =
    scores.length > 0
      ? `${scores[0].model}, ${scores[0].agent || "skillhub-eval"}, ${totalTasks} tasks x 3 runs`
      : null;

  return {
    id: ver.id,
    commit_sha: ver.commit_sha,
    tag: ver.tag,
    tree_hash: ver.tree_hash,
    size_bytes: Number(ver.size_bytes || 0),
    file_count: Number(ver.file_count || 0),
    declared_tools: parseJson<string[]>(ver.declared_tools, []),
    scanner_version: ver.scanner_version,
    ruleset_version: ver.ruleset_version,
    safety_score: ver.safety_score !== null ? Number(ver.safety_score) : null,
    safety_grade: ver.safety_grade,
    grade_regression: Boolean(ver.grade_regression),
    previous_grade: ver.previous_grade,
    permissions,
    permission_labels: permissionLabels,
    summary: ver.summary,
    scanned_at: ver.scanned_at,
    performance: {
      overall,
      overall_lift: overallLift,
      confidence: lowestConf,
      tested_with: testedWith,
      areas,
    },
  };
}

export type SkillCardPayload = {
  id: string;
  source: string;
  source_id: string;
  kind: "skill" | "mcp_server";
  name: string;
  description: string | null;
  license: string | null;
  homepage: string | null;
  stars: number;
  categories: string[];
  status: string;
  first_seen_at: string;
  finding_count: number;
  version: ReturnType<typeof formatVersionSummary> | null;
  install: { source: string; pinned_sha: string | null; tree_hash: string | null };
};

async function buildSkillCards(db: D1Database, skills: SkillRow[]): Promise<SkillCardPayload[]> {
  if (skills.length === 0) return [];

  const verStmt = db.prepare(
    `select v.* from versions v
     inner join (
       select skill_id, max(created_at) as max_created from versions group by skill_id
     ) latest on latest.skill_id = v.skill_id and latest.max_created = v.created_at`,
  );
  const [versionsRes, scoresRes, findingCountsRes] = await db.batch([
    verStmt,
    db.prepare("select * from scores order by area"),
    db.prepare("select version_id, count(*) as c from findings group by version_id"),
  ]);

  const versionBySkill = new Map<string, VersionRow>();
  for (const row of (versionsRes.results ?? []) as unknown as VersionRow[]) {
    versionBySkill.set(row.skill_id, row);
  }

  const scoresByVersion = new Map<string, ScoreRow[]>();
  for (const row of (scoresRes.results ?? []) as unknown as ScoreRow[]) {
    const arr = scoresByVersion.get(row.version_id) ?? [];
    arr.push(row);
    scoresByVersion.set(row.version_id, arr);
  }

  const findingCounts = new Map<string, number>();
  for (const row of (findingCountsRes.results ?? []) as unknown as Array<{ version_id: string; c: number }>) {
    findingCounts.set(row.version_id, Number(row.c));
  }

  return skills.map((s) => {
    const ver = versionBySkill.get(s.id) ?? null;
    const scores = ver ? (scoresByVersion.get(ver.id) ?? []) : [];
    const installSource = s.source === "github" ? `github.com/${s.source_id}` : `${s.source}:${s.source_id}`;
    return {
      id: s.id,
      source: s.source,
      source_id: s.source_id,
      kind: s.kind,
      name: s.name,
      description: s.description,
      license: s.license,
      homepage: s.homepage,
      stars: Number(s.stars || 0),
      categories: parseJson<string[]>(s.categories, ["general"]),
      status: s.status,
      first_seen_at: s.first_seen_at,
      finding_count: ver ? (findingCounts.get(ver.id) ?? 0) : 0,
      version: ver ? formatVersionSummary(ver, scores) : null,
      install: {
        source: installSource,
        pinned_sha: ver?.commit_sha ?? null,
        tree_hash: ver?.tree_hash ?? null,
      },
    };
  });
}

export async function searchSkills(
  db: D1Database,
  opts: {
    q?: string;
    kind?: string;
    min_safety?: string;
    category?: string;
    area?: string;
    license?: string;
    sort?: string;
    limit?: number;
    offset?: number;
  },
) {
  const { results } = await db.prepare("select * from skills where status = 'active'").all<SkillRow>();
  const cards = await buildSkillCards(db, results ?? []);

  const qLower = (opts.q ?? "").trim().toLowerCase();
  const catLower = (opts.category ?? "").trim().toLowerCase();
  const areaLower = (opts.area ?? "").trim().toLowerCase();
  const licLower = (opts.license ?? "").trim().toLowerCase();
  const allowedMaxRank = opts.min_safety ? (GRADE_RANK[opts.min_safety.toLowerCase()] ?? 2) : 2;

  const filtered = cards.filter((card) => {
    if (opts.kind && card.kind !== opts.kind) return false;
    if (licLower && (card.license ?? "").toLowerCase() !== licLower) return false;
    if (catLower && !card.categories.some((c) => c.toLowerCase() === catLower)) return false;
    if (opts.min_safety && card.version) {
      const rank = GRADE_RANK[card.version.safety_grade ?? "red"] ?? 2;
      if (rank > allowedMaxRank) return false;
    }
    if (areaLower) {
      const areas = card.version?.performance.areas ?? {};
      if (!Object.keys(areas).some((a) => a.toLowerCase().includes(areaLower))) return false;
    }
    if (qLower) {
      const hay = [
        card.name,
        card.description ?? "",
        card.source_id,
        card.categories.join(" "),
        card.version?.summary ?? "",
        Object.keys(card.version?.performance.areas ?? {}).join(" "),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(qLower) && !qLower.split(/\s+/).every((tok) => hay.includes(tok))) {
        return false;
      }
    }
    return true;
  });

  const sort = opts.sort || "safety";
  if (sort === "stars") {
    filtered.sort((a, b) => b.stars - a.stars);
  } else if (sort === "recent") {
    filtered.sort((a, b) => b.first_seen_at.localeCompare(a.first_seen_at));
  } else if (sort === "performance") {
    filtered.sort((a, b) => (b.version?.performance.overall ?? -1) - (a.version?.performance.overall ?? -1));
  } else if (sort === "flagged") {
    filtered.sort((a, b) => {
      const ga = GRADE_RANK[a.version?.safety_grade ?? "green"] ?? 0;
      const gb = GRADE_RANK[b.version?.safety_grade ?? "green"] ?? 0;
      if (gb !== ga) return gb - ga;
      return (a.version?.safety_score ?? 0) - (b.version?.safety_score ?? 0);
    });
  } else {
    filtered.sort((a, b) => {
      const ga = GRADE_RANK[a.version?.safety_grade ?? "red"] ?? 2;
      const gb = GRADE_RANK[b.version?.safety_grade ?? "red"] ?? 2;
      if (ga !== gb) return ga - gb;
      const sa = a.version?.safety_score ?? 0;
      const sb = b.version?.safety_score ?? 0;
      if (sb !== sa) return sb - sa;
      return b.stars - a.stars;
    });
  }

  const limit = opts.limit ?? 24;
  const offset = opts.offset ?? 0;
  return {
    items: filtered.slice(offset, offset + limit),
    total: filtered.length,
    limit,
    offset,
  };
}

export async function resolveSkillRow(db: D1Database, idOrName: string): Promise<SkillRow | null> {
  return db
    .prepare(
      "select * from skills where id = ?1 or lower(name) = lower(?1) or lower(source_id) = lower(?1) limit 1",
    )
    .bind(idOrName)
    .first<SkillRow>();
}

export async function getVersionReport(db: D1Database, idOrName: string, sha: string) {
  const skill = await resolveSkillRow(db, idOrName);
  if (!skill) return null;

  const ver = await db
    .prepare(
      "select * from versions where skill_id = ?1 and (commit_sha = ?2 or commit_sha like ?3) order by created_at desc limit 1",
    )
    .bind(skill.id, sha, `${sha}%`)
    .first<VersionRow>();
  if (!ver) return null;

  const [scoresRes, findingsRes, testsRes] = await db.batch([
    db.prepare("select * from scores where version_id = ?1 order by area").bind(ver.id),
    db
      .prepare(
        `select * from findings where version_id = ?1
         order by case severity when 'critical' then 0 when 'high' then 1 when 'medium' then 2 when 'low' then 3 else 4 end, file_path, line`,
      )
      .bind(ver.id),
    db.prepare("select * from test_tasks where version_id = ?1 order by area, task_key").bind(ver.id),
  ]);

  const rawFindings = (findingsRes.results ?? []) as unknown as FindingRow[];
  const repliesByFinding = new Map<string, Array<{ id: string; author_handle: string; body: string; verified_owner: boolean; created_at: string }>>();
  if (rawFindings.length > 0) {
    // Join on version_id instead of IN (?1, ... ?N) to stay well under D1's 100-bind-parameter cap
    const repliesRes = await db
      .prepare(
        `select fr.*
         from finding_replies fr
         join findings f on f.id = fr.finding_id
         where f.version_id = ?1
         order by fr.created_at`,
      )
      .bind(ver.id)
      .all<FindingReplyRow>();
    for (const r of repliesRes.results ?? []) {
      const list = repliesByFinding.get(r.finding_id) ?? [];
      list.push({
        id: r.id,
        author_handle: r.author_handle,
        body: r.body,
        verified_owner: Boolean(r.verified_owner),
        created_at: r.created_at,
      });
      repliesByFinding.set(r.finding_id, list);
    }
  }

  const findings = rawFindings.map((f) => ({
    ...f,
    replies: repliesByFinding.get(f.id) ?? [],
  }));

  const tests = ((testsRes.results ?? []) as unknown as Array<Record<string, unknown>>).map((t) => ({
    id: t.id,
    task_key: t.task_key,
    area: t.area,
    origin: t.origin,
    prompt: t.prompt,
    fixtures: parseJson<string[]>(t.fixtures as string, []),
    checks: parseJson<Array<Record<string, unknown>>>(t.checks as string, []),
  }));

  return {
    skill: {
      id: skill.id,
      name: skill.name,
      source: skill.source,
      source_id: skill.source_id,
      kind: skill.kind,
      license: skill.license,
      status: skill.status,
    },
    version: formatVersionSummary(ver, (scoresRes.results ?? []) as unknown as ScoreRow[]),
    findings,
    tests,
    install: {
      source: skill.source === "github" ? `github.com/${skill.source_id}` : `${skill.source}:${skill.source_id}`,
      pinned_sha: ver.commit_sha,
      tree_hash: ver.tree_hash,
    },
  };
}

export async function getSkillDetail(db: D1Database, idOrName: string) {
  const skill = await resolveSkillRow(db, idOrName);
  if (!skill) return null;

  const cards = await buildSkillCards(db, [skill]);
  const card = cards[0];
  const [historyRes, claimsRes] = await db.batch([
    db
      .prepare(
        "select commit_sha, tag, safety_score, safety_grade, grade_regression, previous_grade, scanned_at, scanner_version, ruleset_version from versions where skill_id = ?1 order by created_at desc",
      )
      .bind(skill.id),
    db
      .prepare("select github_username, status, verified_at from claims where skill_id = ?1")
      .bind(skill.id),
  ]);

  const versionHistory = ((historyRes.results ?? []) as unknown as Array<Record<string, unknown>>).map((v) => ({
    ...v,
    grade_regression: Boolean(v.grade_regression),
  }));

  const fullReport = card.version ? await getVersionReport(db, skill.id, card.version.commit_sha) : null;
  return {
    ...card,
    version_history: versionHistory,
    claims: claimsRes.results ?? [],
    findings: fullReport?.findings ?? [],
    tests: fullReport?.tests ?? [],
  };
}

export async function recommendSkills(
  db: D1Database,
  opts: { task?: string; category?: string; area?: string; min_safety?: string; limit?: number },
) {
  const safeMax = opts.min_safety === "green" ? "green" : "yellow";
  const data = await searchSkills(db, {
    min_safety: safeMax,
    category: opts.category,
    limit: 500,
  });
  const tokens = (opts.task ?? "")
    .replace(/[,.]/g, " ")
    .split(/\s+/)
    .map((t) => t.toLowerCase())
    .filter((t) => t.length > 2);
  const targetArea = (opts.area ?? "").trim().toLowerCase();

  const ranked: Array<{ score: number; card: SkillCardPayload }> = [];
  for (const card of data.items) {
    const ver = card.version;
    if (!ver || ver.safety_grade === "red") continue;
    const areas = ver.performance.areas as Record<string, { pass_rate: number; lift: number }>;
    const hay = [card.name, card.description ?? "", card.categories.join(" "), ver.summary ?? "", Object.keys(areas).join(" ")]
      .join(" ")
      .toLowerCase();
    const textHits = tokens.filter((tok) => hay.includes(tok)).length;

    let areaScore = 0;
    if (targetArea && targetArea in areas) {
      areaScore = areas[targetArea].pass_rate * 60 + areas[targetArea].lift * 40;
    } else if (Object.keys(areas).length > 0) {
      const matched = Object.entries(areas)
        .filter(([k]) => tokens.some((tok) => k.toLowerCase().includes(tok)))
        .map(([, v]) => v);
      const pool = matched.length > 0 ? matched : Object.values(areas);
      const best = pool.reduce((acc, cur) => (cur.pass_rate + cur.lift > acc.pass_rate + acc.lift ? cur : acc));
      areaScore = best.pass_rate * 45 + best.lift * 30;
    }

    if (tokens.length > 0 && textHits === 0 && !(targetArea && targetArea in areas) && !opts.category) continue;
    const safetyBonus = ver.safety_grade === "green" ? 20 : 5;
    const starsBonus = Math.min(10, Math.log10(Math.max(1, card.stars)) * 2.5);
    const rankScore = areaScore + textHits * 12 + safetyBonus + starsBonus + (ver.safety_score ?? 0) * 0.1;
    ranked.push({ score: rankScore, card });
  }

  ranked.sort((a, b) => b.score - a.score);
  return ranked.slice(0, opts.limit ?? 5).map((r) => r.card);
}

export async function getStats(db: D1Database) {
  const [activeRes, delistedRow, jobsRes, openTdRow, catRes, areasRes] = await db.batch([
    db.prepare("select * from skills where status = 'active'"),
    db.prepare("select count(*) as c from skills where status != 'active'"),
    db.prepare("select state, count(*) as c from jobs group by state"),
    db.prepare("select count(*) as c from takedowns where status in ('open', 'reviewing')"),
    db.prepare(
      `select f.category, count(distinct v.skill_id) as c
       from findings f
       join versions v on v.id = f.version_id
       join skills s on s.id = v.skill_id
       where s.status = 'active' and v.commit_sha = s.latest_commit_sha
       group by f.category`,
    ),
    db.prepare(
      `select distinct sc.area
       from scores sc
       join versions v on v.id = sc.version_id
       join skills s on s.id = v.skill_id
       where s.status = 'active'`,
    ),
  ]);

  const activeSkills = (activeRes.results ?? []) as unknown as SkillRow[];
  const cards = await buildSkillCards(db, activeSkills);
  const grades = { green: 0, yellow: 0, red: 0, unscanned: 0 };
  const kinds = { skill: 0, mcp_server: 0 };
  const categories: Record<string, number> = {};

  for (const c of cards) {
    kinds[c.kind] = (kinds[c.kind] ?? 0) + 1;
    for (const cat of c.categories) {
      categories[cat] = (categories[cat] ?? 0) + 1;
    }
    const grade = c.version?.safety_grade;
    if (!grade) grades.unscanned += 1;
    else grades[grade] += 1;
  }

  const total = activeSkills.length;
  const flagged = grades.yellow + grades.red;
  const queue: Record<string, number> = {};
  for (const r of (jobsRes.results ?? []) as unknown as Array<{ state: string; c: number }>) {
    queue[r.state] = Number(r.c);
  }
  const findingsByCategory: Record<string, number> = {};
  for (const r of (catRes.results ?? []) as unknown as Array<{ category: string | null; c: number }>) {
    findingsByCategory[r.category || "general"] = Number(r.c);
  }
  const areas = ((areasRes.results ?? []) as unknown as Array<{ area: string }>).map((r) => r.area).sort();
  const delistedCount = Number(((delistedRow.results ?? [])[0] as { c?: number } | undefined)?.c ?? 0);
  const openTakedowns = Number(((openTdRow.results ?? [])[0] as { c?: number } | undefined)?.c ?? 0);

  return {
    total_skills: total,
    delisted_or_takedown: delistedCount,
    grades,
    flagged_count: flagged,
    flagged_pct: total > 0 ? Number(((flagged / total) * 100).toFixed(1)) : 0,
    red_pct: total > 0 ? Number(((grades.red / total) * 100).toFixed(1)) : 0,
    kinds,
    findings_by_category: findingsByCategory,
    categories,
    areas,
    queue,
    open_takedowns: openTakedowns,
    backend: "d1",
  };
}

export async function enqueueJob(
  db: D1Database,
  opts: { type: string; payload: Record<string, unknown>; dedupe_key?: string | null; priority?: number; max_attempts?: number },
) {
  const now = nowIso();
  const res = await db
    .prepare(
      `insert into jobs (type, payload, dedupe_key, priority, state, attempts, max_attempts, run_after, created_at, updated_at)
       values (?1, ?2, ?3, ?4, 'queued', 0, ?5, ?6, ?6, ?6)
       on conflict (dedupe_key) do nothing
       returning *`,
    )
    .bind(
      opts.type,
      JSON.stringify(opts.payload),
      opts.dedupe_key ?? null,
      opts.priority ?? 100,
      opts.max_attempts ?? 5,
      now,
    )
    .first<JobRow>();
  if (!res) return null;
  return { ...res, payload: parseJson(res.payload, {}) };
}

export async function reapExpiredLeases(db: D1Database): Promise<number> {
  const now = nowIso();
  const res = await db
    .prepare(
      `update jobs
       set state = case when attempts >= max_attempts then 'dead' else 'queued' end,
           lease_until = null, locked_by = null, updated_at = ?1
       where state = 'running' and lease_until is not null and lease_until < ?1`,
    )
    .bind(now)
    .run();
  return Number(res.meta.changes ?? 0);
}

export async function claimJob(db: D1Database, workerId: string, jobTypes: string[], leaseSeconds: number) {
  const now = nowIso();
  const leaseUntil = futureIso(leaseSeconds);
  const placeholders = jobTypes.map((_, i) => `?${i + 2}`).join(",");
  const candidate = await db
    .prepare(
      `select id from jobs
       where state = 'queued' and run_after <= ?1 and type in (${placeholders})
       order by priority asc, id asc limit 1`,
    )
    .bind(now, ...jobTypes)
    .first<{ id: number }>();

  if (!candidate) return null;

  const updated = await db
    .prepare(
      `update jobs
       set state = 'running', locked_by = ?1, lease_until = ?2, attempts = attempts + 1, updated_at = ?3
       where id = ?4 and state = 'queued'
       returning *`,
    )
    .bind(workerId, leaseUntil, now, candidate.id)
    .first<JobRow>();
  if (!updated) return null;
  return { ...updated, payload: parseJson(updated.payload, {}) };
}

export async function ingestScanPayload(
  db: D1Database,
  payload: {
    source: string;
    source_id: string;
    kind: "skill" | "mcp_server";
    name: string;
    description?: string | null;
    license?: string | null;
    homepage?: string | null;
    stars?: number;
    categories?: string[];
    commit_sha: string;
    tag?: string | null;
    tree_hash?: string | null;
    snapshot_key?: string | null;
    size_bytes?: number;
    file_count?: number;
    declared_tools?: string[];
    scanner_version: string;
    ruleset_version: string;
    safety_score: number;
    safety_grade: "green" | "yellow" | "red";
    permissions: Record<string, boolean>;
    summary?: string | null;
    findings: Array<{
      rule_id: string;
      category?: string;
      severity: string;
      file_path?: string;
      line?: number;
      snippet_redacted?: string;
      message: string;
    }>;
    tasks?: Array<{
      task_key: string;
      area: string;
      origin: string;
      prompt: string;
      fixtures?: string[];
      checks?: Array<Record<string, unknown>>;
    }>;
    scores?: Array<{
      area: string;
      pass_rate: number;
      baseline_rate: number;
      lift: number;
      n_tasks: number;
      n_runs: number;
      consistency: number;
      confidence: "low" | "medium" | "high";
      label?: string;
      agent?: string;
      model: string;
    }>;
  },
) {
  const now = nowIso();
  const existingSkill = await db
    .prepare("select id, stars, source_id from skills where source = ?1 and lower(source_id) = lower(?2) order by stars desc, updated_at desc limit 1")
    .bind(payload.source, payload.source_id)
    .first<{ id: string; stars: number; source_id: string }>();

  const skillId = existingSkill?.id ?? crypto.randomUUID();
  const resolvedCategories =
    payload.categories && payload.categories.length > 0
      ? payload.categories
      : classifyCategories({
          name: payload.name,
          source_id: payload.source_id,
          description: payload.description,
          summary: payload.summary,
          declared_tools: payload.declared_tools,
        });
  const categoriesJson = JSON.stringify(resolvedCategories);
  if (existingSkill) {
    await db
      .prepare(
        `update skills set kind = ?1, name = ?2, description = coalesce(?3, description),
         license = coalesce(?4, license), homepage = coalesce(?5, homepage),
         stars = case when ?6 > 0 then ?6 else stars end,
         categories = ?7, latest_commit_sha = ?8, updated_at = ?9 where id = ?10`,
      )
      .bind(
        payload.kind,
        payload.name,
        payload.description ?? null,
        payload.license ?? null,
        payload.homepage ?? null,
        payload.stars ?? 0,
        categoriesJson,
        payload.commit_sha,
        now,
        skillId,
      )
      .run();
  } else {
    await db
      .prepare(
        `insert into skills (id, source, source_id, kind, name, description, license, homepage, stars, categories, status, latest_commit_sha, first_seen_at, updated_at)
         values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 'active', ?11, ?12, ?12)`,
      )
      .bind(
        skillId,
        payload.source,
        payload.source_id,
        payload.kind,
        payload.name,
        payload.description ?? null,
        payload.license ?? null,
        payload.homepage ?? null,
        payload.stars ?? 0,
        categoriesJson,
        payload.commit_sha,
        now,
      )
      .run();
  }

  const prevRow = await db
    .prepare(
      "select safety_grade from versions where skill_id = ?1 and commit_sha != ?2 and scanned_at is not null order by created_at desc limit 1",
    )
    .bind(skillId, payload.commit_sha)
    .first<{ safety_grade: string }>();
  const prevGrade = prevRow?.safety_grade ?? null;
  const regression =
    prevGrade !== null && (GRADE_RANK[payload.safety_grade] ?? 0) > (GRADE_RANK[prevGrade] ?? 0);

  const existingVer = await db
    .prepare("select id from versions where skill_id = ?1 and commit_sha = ?2")
    .bind(skillId, payload.commit_sha)
    .first<{ id: string }>();
  const versionId = existingVer?.id ?? crypto.randomUUID();

  if (existingVer) {
    await db
      .prepare(
        `update versions set tag = coalesce(?1, tag), tree_hash = coalesce(?2, tree_hash),
         snapshot_key = coalesce(?3, snapshot_key), size_bytes = ?4, file_count = ?5,
         declared_tools = ?6, scanner_version = ?7, ruleset_version = ?8,
         safety_score = ?9, safety_grade = ?10, permissions = ?11,
         summary = coalesce(?12, summary), grade_regression = ?13, previous_grade = ?14,
         scanned_at = ?15 where id = ?16`,
      )
      .bind(
        payload.tag ?? null,
        payload.tree_hash ?? null,
        payload.snapshot_key ?? null,
        payload.size_bytes ?? 0,
        payload.file_count ?? 0,
        JSON.stringify(payload.declared_tools ?? []),
        payload.scanner_version,
        payload.ruleset_version,
        payload.safety_score,
        payload.safety_grade,
        JSON.stringify(payload.permissions),
        payload.summary ?? null,
        regression ? 1 : 0,
        prevGrade,
        now,
        versionId,
      )
      .run();
  } else {
    await db
      .prepare(
        `insert into versions (
           id, skill_id, commit_sha, tag, tree_hash, snapshot_key, size_bytes, file_count,
           declared_tools, scanner_version, ruleset_version, safety_score, safety_grade,
           permissions, summary, grade_regression, previous_grade, scanned_at, created_at
         ) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?18)`,
      )
      .bind(
        versionId,
        skillId,
        payload.commit_sha,
        payload.tag ?? null,
        payload.tree_hash ?? null,
        payload.snapshot_key ?? null,
        payload.size_bytes ?? 0,
        payload.file_count ?? 0,
        JSON.stringify(payload.declared_tools ?? []),
        payload.scanner_version,
        payload.ruleset_version,
        payload.safety_score,
        payload.safety_grade,
        JSON.stringify(payload.permissions),
        payload.summary ?? null,
        regression ? 1 : 0,
        prevGrade,
        now,
      )
      .run();
  }

  const stmts: D1PreparedStatement[] = [
    db.prepare("delete from findings where version_id = ?1").bind(versionId),
  ];
  for (const f of payload.findings) {
    stmts.push(
      db
        .prepare(
          `insert into findings (id, version_id, rule_id, category, severity, file_path, line, snippet_redacted, message, created_at)
           values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`,
        )
        .bind(
          crypto.randomUUID(),
          versionId,
          f.rule_id,
          f.category ?? "general",
          f.severity,
          f.file_path ?? null,
          f.line ?? null,
          f.snippet_redacted ?? null,
          f.message,
          now,
        ),
    );
  }
  for (const t of payload.tasks ?? []) {
    stmts.push(
      db
        .prepare(
          `insert into test_tasks (id, version_id, task_key, area, origin, prompt, fixtures, checks, created_at)
           values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
           on conflict (version_id, task_key) do update set
             area = excluded.area, origin = excluded.origin, prompt = excluded.prompt,
             fixtures = excluded.fixtures, checks = excluded.checks`,
        )
        .bind(
          crypto.randomUUID(),
          versionId,
          t.task_key,
          t.area,
          t.origin,
          t.prompt,
          JSON.stringify(t.fixtures ?? []),
          JSON.stringify(t.checks ?? []),
          now,
        ),
    );
  }
  for (const s of payload.scores ?? []) {
    stmts.push(
      db
        .prepare(
          `insert into scores (id, version_id, area, pass_rate, baseline_rate, lift, n_tasks, n_runs, consistency, confidence, label, agent, model, evaluated_at)
           values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
           on conflict (version_id, area, model) do update set
             pass_rate = excluded.pass_rate, baseline_rate = excluded.baseline_rate, lift = excluded.lift,
             n_tasks = excluded.n_tasks, n_runs = excluded.n_runs, consistency = excluded.consistency,
             confidence = excluded.confidence, label = excluded.label, agent = excluded.agent, evaluated_at = excluded.evaluated_at`,
        )
        .bind(
          crypto.randomUUID(),
          versionId,
          s.area,
          s.pass_rate,
          s.baseline_rate,
          s.lift,
          s.n_tasks,
          s.n_runs,
          s.consistency,
          s.confidence,
          s.label ?? "Auto-tested",
          s.agent ?? "skillhub-eval",
          s.model,
          now,
        ),
    );
  }
  await db.batch(stmts);

  return { skill_id: skillId, version_id: versionId, grade_regression: regression };
}

export async function saveTasksAndScores(
  db: D1Database,
  versionId: string,
  tasks: Array<Record<string, unknown>>,
  scores: Array<Record<string, unknown>>,
) {
  const now = nowIso();
  const stmts: D1PreparedStatement[] = [];
  for (const t of tasks) {
    stmts.push(
      db
        .prepare(
          `insert into test_tasks (id, version_id, task_key, area, origin, prompt, fixtures, checks, created_at)
           values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
           on conflict (version_id, task_key) do update set
             area = excluded.area, origin = excluded.origin, prompt = excluded.prompt,
             fixtures = excluded.fixtures, checks = excluded.checks`,
        )
        .bind(
          crypto.randomUUID(),
          versionId,
          String(t.task_key),
          String(t.area),
          String(t.origin),
          String(t.prompt),
          JSON.stringify(t.fixtures ?? []),
          JSON.stringify(t.checks ?? []),
          now,
        ),
    );
  }
  for (const s of scores) {
    stmts.push(
      db
        .prepare(
          `insert into scores (id, version_id, area, pass_rate, baseline_rate, lift, n_tasks, n_runs, consistency, confidence, label, agent, model, evaluated_at)
           values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
           on conflict (version_id, area, model) do update set
             pass_rate = excluded.pass_rate, baseline_rate = excluded.baseline_rate, lift = excluded.lift,
             n_tasks = excluded.n_tasks, n_runs = excluded.n_runs, consistency = excluded.consistency,
             confidence = excluded.confidence, label = excluded.label, agent = excluded.agent, evaluated_at = excluded.evaluated_at`,
        )
        .bind(
          crypto.randomUUID(),
          versionId,
          String(s.area),
          Number(s.pass_rate),
          Number(s.baseline_rate),
          Number(s.lift),
          Number(s.n_tasks),
          Number(s.n_runs),
          Number(s.consistency),
          String(s.confidence),
          String(s.label ?? "Auto-tested"),
          String(s.agent ?? "skillhub-eval"),
          String(s.model),
          now,
        ),
    );
  }
  if (stmts.length > 0) await db.batch(stmts);
}

/** Merge case-insensitive duplicate GitHub skill rows (e.g. Appllama/... vs appllama/...). */
export async function dedupeSkills(db: D1Database) {
  const { results } = await db
    .prepare("select id, source, source_id, stars, updated_at from skills order by stars desc, updated_at desc")
    .all<{ id: string; source: string; source_id: string; stars: number; updated_at: string }>();

  const keeperByKey = new Map<string, { id: string; source_id: string; stars: number }>();
  const duplicates: Array<{ removeId: string; keepId: string; source_id: string }> = [];

  for (const row of results ?? []) {
    const key = `${row.source}:${row.source_id.toLowerCase()}`;
    const existing = keeperByKey.get(key);
    if (!existing) {
      keeperByKey.set(key, { id: row.id, source_id: row.source_id, stars: Number(row.stars ?? 0) });
    } else {
      duplicates.push({ removeId: row.id, keepId: existing.id, source_id: row.source_id });
    }
  }

  for (const dup of duplicates) {
    await db.batch([
      db.prepare("update claims set skill_id = ?1 where skill_id = ?2").bind(dup.keepId, dup.removeId),
      db.prepare("update takedowns set skill_id = ?1 where skill_id = ?2").bind(dup.keepId, dup.removeId),
      db
        .prepare(
          `delete from scores where version_id in (
             select id from versions where skill_id = ?1
           )`,
        )
        .bind(dup.removeId),
      db
        .prepare(
          `delete from test_tasks where version_id in (
             select id from versions where skill_id = ?1
           )`,
        )
        .bind(dup.removeId),
      db
        .prepare(
          `delete from finding_replies where finding_id in (
             select f.id from findings f join versions v on v.id = f.version_id where v.skill_id = ?1
           )`,
        )
        .bind(dup.removeId),
      db
        .prepare(
          `delete from findings where version_id in (
             select id from versions where skill_id = ?1
           )`,
        )
        .bind(dup.removeId),
      db.prepare("delete from versions where skill_id = ?1").bind(dup.removeId),
      db.prepare("delete from skills where id = ?1").bind(dup.removeId),
    ]);
  }

  return { removed: duplicates.length, merged: duplicates.map((d) => d.source_id) };
}
