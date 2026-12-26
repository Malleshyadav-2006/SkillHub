/**
 * Deterministic multi-label categorizer covering 22 human & AI-agent domains.
 * Synchronized with services/crawler/categorizer.py.
 */

export interface CategoryDef {
  slug: string;
  label: string;
  pattern: RegExp;
}

export const CATEGORY_DEFS: CategoryDef[] = [
  { slug: "pdf-docs", label: "PDF & Docs", pattern: /\b(pdf|docx?|pptx?|xlsx?|excel|powerpoint|presentation|invoice|ocr|markdown|docs?|documentation|word|slide|notion|obsidian|note|resume)\b/gi },
  { slug: "data-sql", label: "Data & SQL", pattern: /\b(sql|postgres|postgresql|mysql|sqlite|mongo|mongodb|redis|supabase|neon|csv|pandas|dataframe|analytics|bigquery|duckdb|warehouse|etl|database|db|jupyter)\b/gi },
  { slug: "browser-scraping", label: "Browser & Scraping", pattern: /\b(browser|playwright|puppeteer|selenium|chrome|chromium|devtools|scrap(?:e|ing|er)|crawl(?:er|ing)?|firecrawl|headless|web[- ]automation)\b/gi },
  { slug: "git-github", label: "Git & GitHub", pattern: /\b(git|github|gitlab|bitbucket|pull[- ]request|commit|repo(?:sitory)?|branch|issue|changelog|worktree)\b/gi },
  { slug: "code-review", label: "Code Review & Refactor", pattern: /\b(code[- ]?review|pr[- ]?review|refactor(?:ing)?|clean[- ]?code|lint(?:er)?|eslint|ruff|sonarqube|static[- ]analysis|tech[- ]debt|review(?:er)?)\b/gi },
  { slug: "perf-optimization", label: "App Optimization", pattern: /\b(optimi[sz](?:e|er|ation)|performance|profil(?:e|er|ing)|lighthouse|core[- ]web[- ]vitals|bundle[- ]size|latency|caching|memory[- ]leak|speedup|benchmark)\b/gi },
  { slug: "frontend-ui", label: "Frontend & UI", pattern: /\b(react|next\.?js|vue|svelte|angular|tailwind|css|html|ui|ux|component|frontend|vite|design[- ]system|astro|remix)\b/gi },
  { slug: "backend-api", label: "Backend & APIs", pattern: /\b(fastapi|django|flask|express|hono|nestjs|spring|graphql|grpc|rest[- ]api|openapi|swagger|postman|webhook|microservice|backend|node\.?js|python)\b/gi },
  { slug: "mobile-apps", label: "Mobile Apps", pattern: /\b(android|ios|swift|swiftui|kotlin|flutter|dart|react[- ]native|expo|xcode|mobile|apk|app[- ]store)\b/gi },
  { slug: "testing-qa", label: "Testing & QA", pattern: /\b(test(?:ing|s)?|pytest|jest|vitest|cypress|qa|debug(?:ger|ging)?|coverage|e2e|mutation[- ]test|fuzz)\b/gi },
  { slug: "security-audit", label: "Security & Audit", pattern: /\b(security|audit|vuln(?:erability)?|pentest|scan(?:ner)?|owasp|secret|auth|oauth|cve|malware|bughunt|bug[- ]hunt|compliance|forensic)\b/gi },
  { slug: "devops-cloud", label: "DevOps & Cloud", pattern: /\b(docker|kubernetes|k8s|terraform|aws|azure|gcp|cloudflare|vercel|netlify|ci\/?cd|deploy|devops|infra|linux|ssh|monitor|prometheus|grafana|sentry|datadog)\b/gi },
  { slug: "search-rag", label: "Search & RAG", pattern: /\b(search|rag|vector|embedding|memory|knowledge|qdrant|pinecone|weaviate|semantic|tavily|brave|exa|perplexity|context|retrieval)\b/gi },
  { slug: "ai-ml-llm", label: "AI, ML & Agents", pattern: /\b(llm|prompt[- ]engineering|fine[- ]tun|pytorch|tensorflow|scikit|machine[- ]learning|deep[- ]learning|transformer|langchain|langgraph|autogen|crewai|agentic|eval(?:s|uation)?|mcp)\b/gi },
  { slug: "game-dev", label: "Game Development", pattern: /\b(game[- ]?dev|gamedev|unity|godot|unreal|ue5|phaser|bevy|roblox|pixi(?:js)?|sprite|tilemap|shader|game[- ]engine|rpg|platformer|roguelike|ebitengine|love2d|defold)\b/gi },
  { slug: "science-bio", label: "Science & Research", pattern: /\b(science|scientific|biology|bioinformatics|chemistry|cheminformatics|protein|alphafold|rdkit|genomic|clinical|pubmed|arxiv|biorxiv|research|paper|physics|math|latex|citation)\b/gi },
  { slug: "video-editing", label: "Video Editing", pattern: /\b(video|ffmpeg|remotion|subtitle|caption|movie|editing|editor|cinema|motion[- ]graphics|storyboard|timeline|youtube|tiktok|reels|animation|gif)\b/gi },
  { slug: "audio-music", label: "Audio & Voice", pattern: /\b(audio|music|whisper|tts|text[- ]to[- ]speech|voice|speech|podcast|midi|spotify|elevenlabs|transcrib(?:e|ing)|sound|sfx)\b/gi },
  { slug: "graphics-3d", label: "Graphics, Design & 3D", pattern: /\b(graphic(?:s)?|photoshop|illustrator|canva|figma|blender|3d|cad|svg|draw\.?io|diagram|logo|poster|excalidraw|mermaid|lottie|comfyui|image[- ]gen|visual)\b/gi },
  { slug: "writing-marketing", label: "Writing, SEO & Marketing", pattern: /\b(writing|copywriting|blog|seo|marketing|content|newsletter|article|story|proofread|translate|translation|brand|ads|campaign|ecommerce|shopify)\b/gi },
  { slug: "comms-productivity", label: "Comms & Productivity", pattern: /\b(slack|discord|telegram|email|gmail|calendar|jira|linear|asana|trello|zoom|teams|whatsapp|twitter|reddit|social|n8n|zapier|workflow|task|schedule)\b/gi },
  { slug: "finance-payments", label: "Finance & Payments", pattern: /\b(stripe|payment|finance|financial|stock|crypto|bitcoin|trading|accounting|billing|tax|portfolio|bank|fintech|budget)\b/gi },
];

export const CATEGORY_LABELS: Record<string, string> = Object.fromEntries([
  ...CATEGORY_DEFS.map((c) => [c.slug, c.label]),
  ["design-media", "Graphics, Design & 3D"],
  ["general", "General"],
]);

export function classifyCategories(input: {
  name?: string | null;
  source_id?: string | null;
  description?: string | null;
  summary?: string | null;
  declared_tools?: string[];
  max?: number;
}): string[] {
  const haystack = [
    input.name ?? "",
    input.source_id ?? "",
    input.description ?? "",
    input.summary ?? "",
    (input.declared_tools ?? []).join(" "),
  ].join(" ");

  const scored: Array<{ hits: number; slug: string }> = [];
  for (const def of CATEGORY_DEFS) {
    def.pattern.lastIndex = 0;
    const matched = new Set<string>();
    let m: RegExpExecArray | null;
    while ((m = def.pattern.exec(haystack)) !== null) {
      matched.add(m[0].toLowerCase());
    }
    if (matched.size > 0) {
      scored.push({ hits: matched.size, slug: def.slug });
    }
  }
  scored.sort((a, b) => b.hits - a.hits || a.slug.localeCompare(b.slug));
  const top = scored.slice(0, input.max ?? 3).map((s) => s.slug);
  return top.length > 0 ? top : ["general"];
}
