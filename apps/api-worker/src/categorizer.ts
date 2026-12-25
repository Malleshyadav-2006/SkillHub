/**
 * Deterministic multi-label categorizer synchronized with services/crawler/categorizer.py.
 */

export interface CategoryDef {
  slug: string;
  label: string;
  pattern: RegExp;
}

export const CATEGORY_DEFS: CategoryDef[] = [
  { slug: "pdf-docs", label: "PDF & Docs", pattern: /\b(pdf|docx?|pptx?|xlsx?|excel|invoice|ocr|markdown|docs?|documentation|word|slide|notion|obsidian|writing|note|resume)\b/gi },
  { slug: "data-sql", label: "Data & SQL", pattern: /\b(sql|postgres|postgresql|mysql|sqlite|mongo|mongodb|redis|supabase|neon|csv|pandas|dataframe|analytics|bigquery|duckdb|warehouse|etl|database|db)\b/gi },
  { slug: "browser-scraping", label: "Browser & Scraping", pattern: /\b(browser|playwright|puppeteer|selenium|chrome|chromium|devtools|scrap(?:e|ing|er)|crawl(?:er|ing)?|firecrawl|headless|automation)\b/gi },
  { slug: "git-github", label: "Git & GitHub", pattern: /\b(git|github|gitlab|bitbucket|pull[- ]request|commit|repo(?:sitory)?|branch|issue|changelog|pr[- ]review)\b/gi },
  { slug: "frontend-ui", label: "Frontend & UI", pattern: /\b(react|next\.?js|vue|svelte|angular|tailwind|css|html|ui|ux|component|frontend|vite|design[- ]system)\b/gi },
  { slug: "testing-qa", label: "Testing & QA", pattern: /\b(test(?:ing|s)?|pytest|jest|vitest|cypress|qa|debug(?:ger|ging)?|lint(?:er)?|benchmark|coverage|e2e)\b/gi },
  { slug: "security-audit", label: "Security & Audit", pattern: /\b(security|audit|vuln(?:erability)?|pentest|scan(?:ner)?|owasp|secret|auth|oauth|cve|malware|bughunt|bug[- ]hunt|compliance)\b/gi },
  { slug: "devops-cloud", label: "DevOps & Cloud", pattern: /\b(docker|kubernetes|k8s|terraform|aws|azure|gcp|cloudflare|vercel|netlify|ci\/?cd|deploy|devops|infra|linux|ssh|monitor|prometheus|grafana)\b/gi },
  { slug: "search-rag", label: "Search & RAG", pattern: /\b(search|rag|vector|embedding|memory|knowledge|qdrant|pinecone|weaviate|semantic|tavily|brave|exa|perplexity|context|research)\b/gi },
  { slug: "comms-productivity", label: "Comms & Productivity", pattern: /\b(slack|discord|telegram|email|gmail|calendar|jira|linear|asana|trello|zoom|teams|whatsapp|twitter|reddit|social|marketing|adhd|workflow)\b/gi },
  { slug: "finance-payments", label: "Finance & Payments", pattern: /\b(stripe|payment|finance|financial|stock|crypto|bitcoin|trading|accounting|billing|shopify|ecommerce|invoice)\b/gi },
  { slug: "design-media", label: "Design & 3D", pattern: /\b(figma|blender|unity|godot|3d|svg|draw\.?io|diagram|image|video|audio|whisper|tts|voice|excalidraw|mermaid|canvas)\b/gi },
];

export const CATEGORY_LABELS: Record<string, string> = Object.fromEntries([
  ...CATEGORY_DEFS.map((c) => [c.slug, c.label]),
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
