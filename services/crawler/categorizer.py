"""Deterministic multi-label categorizer for AI agent skills & MCP servers.

Uses keyword patterns over repo slug, name, description, summary, and declared tools.
Keep taxonomy synchronized with apps/api-worker/src/categorizer.ts.
"""

from __future__ import annotations

import re

CATEGORY_DEFS: list[tuple[str, str, re.Pattern[str]]] = [
    ("pdf-docs", "PDF & Docs", re.compile(r"\b(pdf|docx?|pptx?|xlsx?|excel|invoice|ocr|markdown|docs?|documentation|word|slide|notion|obsidian|writing|note|resume)\b", re.I)),
    ("data-sql", "Data & SQL", re.compile(r"\b(sql|postgres|postgresql|mysql|sqlite|mongo|mongodb|redis|supabase|neon|csv|pandas|dataframe|analytics|bigquery|duckdb|warehouse|etl|database|db)\b", re.I)),
    ("browser-scraping", "Browser & Scraping", re.compile(r"\b(browser|playwright|puppeteer|selenium|chrome|chromium|devtools|scrap(?:e|ing|er)|crawl(?:er|ing)?|firecrawl|headless|automation)\b", re.I)),
    ("git-github", "Git & GitHub", re.compile(r"\b(git|github|gitlab|bitbucket|pull[- ]request|commit|repo(?:sitory)?|branch|issue|changelog|pr[- ]review)\b", re.I)),
    ("frontend-ui", "Frontend & UI", re.compile(r"\b(react|next\.?js|vue|svelte|angular|tailwind|css|html|ui|ux|component|frontend|vite|design[- ]system)\b", re.I)),
    ("testing-qa", "Testing & QA", re.compile(r"\b(test(?:ing|s)?|pytest|jest|vitest|cypress|qa|debug(?:ger|ging)?|lint(?:er)?|benchmark|coverage|e2e)\b", re.I)),
    ("security-audit", "Security & Audit", re.compile(r"\b(security|audit|vuln(?:erability)?|pentest|scan(?:ner)?|owasp|secret|auth|oauth|cve|malware|bughunt|bug[- ]hunt|compliance)\b", re.I)),
    ("devops-cloud", "DevOps & Cloud", re.compile(r"\b(docker|kubernetes|k8s|terraform|aws|azure|gcp|cloudflare|vercel|netlify|ci/?cd|deploy|devops|infra|linux|ssh|monitor|prometheus|grafana)\b", re.I)),
    ("search-rag", "Search & RAG", re.compile(r"\b(search|rag|vector|embedding|memory|knowledge|qdrant|pinecone|weaviate|semantic|tavily|brave|exa|perplexity|context|research)\b", re.I)),
    ("comms-productivity", "Comms & Productivity", re.compile(r"\b(slack|discord|telegram|email|gmail|calendar|jira|linear|asana|trello|zoom|teams|whatsapp|twitter|reddit|social|marketing|adhd|workflow)\b", re.I)),
    ("finance-payments", "Finance & Payments", re.compile(r"\b(stripe|payment|finance|financial|stock|crypto|bitcoin|trading|accounting|billing|shopify|ecommerce|invoice)\b", re.I)),
    ("design-media", "Design & 3D", re.compile(r"\b(figma|blender|unity|godot|3d|svg|draw\.?io|diagram|image|video|audio|whisper|tts|voice|excalidraw|mermaid|canvas)\b", re.I)),
]


def classify_categories(
    *,
    name: str = "",
    source_id: str = "",
    description: str | None = None,
    summary: str | None = None,
    declared_tools: list[str] | None = None,
    max_categories: int = 3,
) -> list[str]:
    """Return up to max_categories matching category slugs (fallback: ['general'])."""
    haystack = " ".join(
        [
            name or "",
            source_id or "",
            description or "",
            summary or "",
            " ".join(declared_tools or []),
        ]
    )
    scored: list[tuple[int, str]] = []
    for slug, _label, pattern in CATEGORY_DEFS:
        hits = len(set(m.group(0).lower() for m in pattern.finditer(haystack)))
        if hits > 0:
            scored.append((hits, slug))
    scored.sort(key=lambda pair: (-pair[0], pair[1]))
    result = [slug for _, slug in scored[:max_categories]]
    return result if result else ["general"]
