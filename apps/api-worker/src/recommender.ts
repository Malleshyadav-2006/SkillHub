/**
 * Multi-signal task-to-skill analyzer & accuracy ranker.
 * Enables AI coding agents to describe a task in natural language, understand detected
 * categories & intent synonyms, and pick the single safest, highest-accuracy verified skill.
 */

import { classifyCategories } from "./categorizer";
import type { SkillCardPayload } from "./db";

const STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "into", "your", "our", "you", "need",
  "help", "want", "please", "make", "build", "create", "write", "give", "find", "pick", "best",
  "most", "accurate", "good", "skill", "skills", "mcp", "server", "agent", "agents", "task",
  "tasks", "using", "use", "can", "how", "what", "when", "some", "any", "all", "are", "was",
  "will", "would", "could", "should", "have", "has", "about", "like", "app", "tool", "tools",
  "or", "to", "my", "in", "on", "at", "of", "by", "is", "it", "be", "as", "an", "if", "no",
  "so", "up", "do", "go", "me", "we", "add", "get", "set", "new", "fix", "run",
]);

function matchesTerm(haystack: string, term: string): boolean {
  if (!term) return false;
  if (term.length <= 4) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i").test(haystack);
  }
  return haystack.includes(term);
}

const SYNONYM_GROUPS: Array<{ triggers: string[]; expands: string[] }> = [
  { triggers: ["video", "edit", "editing", "reel", "reels", "shorts", "movie", "clip", "subtitle", "caption", "youtube", "tiktok"], expands: ["video", "ffmpeg", "remotion", "subtitle", "caption", "editing", "animation", "storyboard", "cinema", "motion"] },
  { triggers: ["audio", "music", "voice", "tts", "speech", "podcast", "transcribe", "whisper", "sound", "sfx"], expands: ["audio", "music", "whisper", "tts", "voice", "speech", "podcast", "transcribe", "elevenlabs"] },
  { triggers: ["graphic", "graphics", "design", "logo", "poster", "banner", "illustration", "image", "photoshop", "canva", "figma", "lottie", "svg", "diagram"], expands: ["graphic", "design", "figma", "canva", "photoshop", "image", "svg", "canvas", "visual", "lottie", "blender", "diagram"] },
  { triggers: ["3d", "blender", "cad", "mesh", "shader", "render", "sculpt"], expands: ["3d", "blender", "cad", "shader", "render", "threejs", "gltf", "webgl"] },
  { triggers: ["game", "gamedev", "unity", "godot", "unreal", "ue5", "roblox", "phaser", "bevy", "platformer", "rpg", "sprite"], expands: ["game", "unity", "godot", "unreal", "phaser", "bevy", "roblox", "shader", "tilemap", "sprite", "threejs"] },
  { triggers: ["science", "scientific", "bio", "biology", "chem", "chemistry", "protein", "dna", "genomic", "clinical", "paper", "papers", "arxiv", "pubmed", "research", "math", "physics", "literature"], expands: ["science", "biology", "chemistry", "bioinformatics", "protein", "alphafold", "rdkit", "arxiv", "pubmed", "paper", "research", "citation", "latex", "math"] },
  { triggers: ["optimize", "optimization", "optimizer", "slow", "fast", "speed", "performance", "profile", "profiler", "profiling", "bundle", "lighthouse", "vitals", "latency", "cache", "leak"], expands: ["optimize", "optimization", "performance", "profiler", "lighthouse", "bundle", "latency", "caching", "benchmark", "speed"] },
  { triggers: ["review", "reviewer", "refactor", "refactoring", "cleanup", "clean", "lint", "linter", "pr", "quality", "debt"], expands: ["review", "pr", "refactor", "lint", "eslint", "ruff", "quality", "clean", "audit", "debug"] },
  { triggers: ["python", "ponytail", "fastapi", "django", "flask", "pip", "poetry", "pytest", "pandas"], expands: ["python", "fastapi", "django", "flask", "pytest", "pandas", "uv", "backend"] },
  { triggers: ["pdf", "excel", "xlsx", "csv", "word", "docx", "invoice", "table", "ocr"], expands: ["pdf", "excel", "xlsx", "csv", "docx", "invoice", "table", "ocr", "markdown", "docs"] },
  { triggers: ["slide", "slides", "deck", "powerpoint", "pptx", "presentation", "keynote"], expands: ["pptx", "powerpoint", "slide", "presentation", "deck", "keynote"] },
  { triggers: ["scrape", "scraping", "crawl", "browser", "playwright", "puppeteer", "selenium", "headless", "chrome", "devtools"], expands: ["scrape", "crawl", "browser", "playwright", "puppeteer", "selenium", "devtools", "firecrawl", "headless"] },
  { triggers: ["sql", "database", "db", "postgres", "postgresql", "mysql", "sqlite", "mongo", "mongodb", "redis", "supabase", "neon", "query"], expands: ["sql", "postgres", "mysql", "sqlite", "mongo", "redis", "supabase", "neon", "database", "analytics", "bigquery", "duckdb"] },
  { triggers: ["security", "secure", "audit", "pentest", "vulnerability", "vuln", "owasp", "cve", "secret", "auth", "oauth", "xss", "injection"], expands: ["security", "audit", "pentest", "owasp", "vulnerability", "cve", "scanner", "secret", "auth", "oauth"] },
  { triggers: ["deploy", "docker", "kubernetes", "k8s", "aws", "azure", "gcp", "cloudflare", "terraform", "vercel", "ci", "cd", "devops", "monitor", "sentry"], expands: ["docker", "kubernetes", "k8s", "aws", "cloudflare", "terraform", "vercel", "deploy", "devops", "grafana", "sentry", "prometheus"] },
  { triggers: ["mobile", "android", "ios", "swift", "swiftui", "kotlin", "flutter", "dart", "expo", "native"], expands: ["android", "ios", "swift", "kotlin", "flutter", "mobile", "expo", "react-native"] },
  { triggers: ["test", "testing", "qa", "e2e", "cypress", "jest", "vitest", "debug", "bug", "coverage"], expands: ["test", "testing", "qa", "e2e", "cypress", "jest", "vitest", "pytest", "debug", "playwright"] },
  { triggers: ["seo", "blog", "copywriting", "marketing", "content", "newsletter", "article", "social", "ads"], expands: ["seo", "blog", "copywriting", "marketing", "content", "newsletter", "writing", "social", "brand"] },
  { triggers: ["rag", "vector", "embedding", "memory", "search", "knowledge", "semantic"], expands: ["rag", "vector", "embedding", "memory", "search", "knowledge", "qdrant", "pinecone", "tavily", "exa"] },
  { triggers: ["slack", "discord", "telegram", "email", "gmail", "calendar", "jira", "linear", "notion", "obsidian", "workflow", "n8n", "zapier", "automate"], expands: ["slack", "discord", "email", "gmail", "calendar", "jira", "linear", "notion", "obsidian", "n8n", "zapier", "workflow"] },
  { triggers: ["finance", "stripe", "payment", "stock", "crypto", "trading", "accounting", "billing", "tax"], expands: ["stripe", "payment", "finance", "stock", "crypto", "trading", "accounting", "billing", "fintech"] },
  { triggers: ["prompt", "llm", "eval", "finetune", "langchain", "langgraph", "autogen"], expands: ["prompt", "llm", "eval", "agentic", "langchain", "langgraph", "pytorch", "transformer"] },
];

export interface TaskAnalysis {
  raw_task: string;
  keywords: string[];
  expanded_terms: string[];
  detected_categories: string[];
  preferred_kind: "skill" | "mcp_server" | "any";
}

export interface RankedRecommendation {
  card: SkillCardPayload;
  match_score: number;
  matched_terms: string[];
  matched_categories: string[];
  why_picked: string;
  confidence_level: "high" | "medium" | "low";
}

export function analyzeTask(task: string, explicitCategory?: string): TaskAnalysis {
  const cleaned = task.toLowerCase().replace(/[^a-z0-9+#.-]+/g, " ").trim();
  const rawTokens = cleaned.split(/\s+/).filter(Boolean);
  const keywords = Array.from(new Set(rawTokens.filter((t) => t.length >= 2 && !STOPWORDS.has(t))));

  const expandedSet = new Set<string>(keywords);
  for (const group of SYNONYM_GROUPS) {
    if (group.triggers.some((trig) => matchesTerm(cleaned, trig) || keywords.includes(trig))) {
      for (const ex of group.expands) expandedSet.add(ex);
    }
  }

  const detectedCats = classifyCategories({ description: task, summary: Array.from(expandedSet).join(" "), max: 3 }).filter(
    (c) => c !== "general",
  );
  if (explicitCategory && !detectedCats.includes(explicitCategory)) {
    detectedCats.unshift(explicitCategory);
  }

  let preferred_kind: "skill" | "mcp_server" | "any" = "any";
  if (/\bmcp\b|server|connector|integration/.test(cleaned)) preferred_kind = "mcp_server";
  else if (/\bskill\b|prompt|guide|workflow/.test(cleaned)) preferred_kind = "skill";

  return {
    raw_task: task,
    keywords,
    expanded_terms: Array.from(expandedSet),
    detected_categories: detectedCats,
    preferred_kind,
  };
}

export function rankSkillsForTask(
  cards: SkillCardPayload[],
  opts: {
    task: string;
    category?: string;
    area?: string;
    min_safety?: "green" | "yellow";
    limit?: number;
  },
): { analysis: TaskAnalysis; items: RankedRecommendation[]; alternatives_count: number } {
  const analysis = analyzeTask(opts.task, opts.category);
  const targetArea = (opts.area ?? "").toLowerCase().trim();
  const minSafety = opts.min_safety === "green" ? "green" : "yellow";
  const maxRank = minSafety === "green" ? 0 : 1;
  const GRADE_ORDER: Record<string, number> = { green: 0, yellow: 1, red: 2 };

  const primaryTerms = analysis.keywords;
  const synonymTerms = analysis.expanded_terms.filter((t) => !primaryTerms.includes(t));

  const ranked: RankedRecommendation[] = [];

  for (const card of cards) {
    const ver = card.version;
    if (!ver || !ver.safety_grade) continue;
    if ((GRADE_ORDER[ver.safety_grade] ?? 2) > maxRank) continue; // Red NEVER recommended
    if (opts.category && !card.categories.some((c) => c.toLowerCase() === opts.category!.toLowerCase())) continue;

    const nameLow = card.name.toLowerCase();
    const repoLow = card.source_id.toLowerCase();
    const descLow = `${card.description ?? ""} ${ver.summary ?? ""}`.toLowerCase();
    const toolsLow = (ver.declared_tools ?? []).join(" ").toLowerCase();
    const areas = (ver.performance.areas ?? {}) as Record<string, { pass_rate: number; lift: number }>;
    const areaKeys = Object.keys(areas).map((k) => k.toLowerCase());

    const matchedTerms: string[] = [];
    let relevance = 0;

    for (const term of primaryTerms) {
      let hit = false;
      if (matchesTerm(nameLow, term)) {
        relevance += 20;
        hit = true;
      }
      if (matchesTerm(repoLow, term)) {
        relevance += 15;
        hit = true;
      }
      if (matchesTerm(toolsLow, term) || areaKeys.some((k) => matchesTerm(k, term))) {
        relevance += 12;
        hit = true;
      }
      if (matchesTerm(descLow, term)) {
        relevance += 8;
        hit = true;
      }
      if (hit) matchedTerms.push(term);
    }

    for (const syn of synonymTerms) {
      let hit = false;
      if (matchesTerm(nameLow, syn)) {
        relevance += 9;
        hit = true;
      } else if (matchesTerm(repoLow, syn)) {
        relevance += 7;
        hit = true;
      } else if (matchesTerm(toolsLow, syn) || areaKeys.some((k) => matchesTerm(k, syn))) {
        relevance += 6;
        hit = true;
      } else if (matchesTerm(descLow, syn)) {
        relevance += 3;
        hit = true;
      }
      if (hit && !matchedTerms.includes(syn)) matchedTerms.push(syn);
    }

    const matchedCategories = card.categories.filter((c) => analysis.detected_categories.includes(c));
    relevance += matchedCategories.length * 14;

    // Strict relevance gate: never let benchmark scores promote an unrelated skill
    if (primaryTerms.length > 0 && relevance === 0 && !opts.category) {
      continue;
    }

    let benchBonus = 0;
    if (targetArea && targetArea in areas) {
      benchBonus = areas[targetArea].pass_rate * 22 + Math.max(0, areas[targetArea].lift) * 18;
    } else if (Object.keys(areas).length > 0) {
      const best = Object.values(areas).reduce((acc, cur) => (cur.pass_rate + cur.lift > acc.pass_rate + acc.lift ? cur : acc));
      benchBonus = best.pass_rate * 16 + Math.max(0, best.lift) * 14;
    }

    const safetyBonus = ver.safety_grade === "green" ? 18 : 4;
    const kindBonus = analysis.preferred_kind !== "any" && card.kind === analysis.preferred_kind ? 6 : 0;
    const starsBonus = Math.min(14, Math.log10(Math.max(1, card.stars) + 1) * 3.5);
    const docsBonus = (card.description ? 2 : 0) + (ver.summary ? 1 : 0) + (card.license ? 1 : 0);

    const rawScore = relevance + benchBonus + safetyBonus + kindBonus + starsBonus + docsBonus + (ver.safety_score ?? 0) * 0.08;
    const matchScore = Math.min(100, Math.round(rawScore));

    const reasons: string[] = [];
    if (matchedTerms.length > 0) reasons.push(`matches ${matchedTerms.slice(0, 4).join(", ")}`);
    if (matchedCategories.length > 0) reasons.push(`category: ${matchedCategories.join(", ")}`);
    if (ver.safety_grade === "green") reasons.push(`GREEN ${ver.safety_score ?? 100}/100`);
    else reasons.push(`YELLOW ${ver.safety_score ?? "?"}/100`);
    if (card.stars > 0) reasons.push(`${card.stars.toLocaleString()} GitHub stars`);
    if (benchBonus > 0 && ver.performance.overall != null) {
      reasons.push(`${ver.performance.overall}% benchmark pass rate`);
    }

    const confidence_level: "high" | "medium" | "low" =
      benchBonus > 0 || (matchedTerms.length >= 2 && ver.safety_grade === "green" && card.stars >= 50)
        ? "high"
        : matchedTerms.length >= 1 && ver.safety_grade === "green"
          ? "medium"
          : "low";

    ranked.push({
      card,
      match_score: matchScore,
      matched_terms: matchedTerms.slice(0, 6),
      matched_categories: matchedCategories,
      why_picked: reasons.join(" · "),
      confidence_level,
    });
  }

  ranked.sort((a, b) => b.match_score - a.match_score || b.card.stars - a.card.stars);
  const limit = opts.limit ?? 5;
  return {
    analysis,
    items: ranked.slice(0, limit),
    alternatives_count: Math.max(0, ranked.length - limit),
  };
}
