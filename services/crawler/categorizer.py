"""Deterministic multi-label categorizer for AI agent skills & MCP servers.

Covers 22 human and AI-agent task domains across engineering, science, creative media,
games, optimization, code review, mobile, productivity, and finance.
Keep taxonomy synchronized with apps/api-worker/src/categorizer.ts.
"""

from __future__ import annotations

import re

CATEGORY_DEFS: list[tuple[str, str, re.Pattern[str]]] = [
    ("pdf-docs", "PDF & Docs", re.compile(r"\b(pdf|docx?|pptx?|xlsx?|excel|powerpoint|presentation|invoice|ocr|markdown|docs?|documentation|word|slide|notion|obsidian|note|resume)\b", re.I)),
    ("data-sql", "Data & SQL", re.compile(r"\b(sql|postgres|postgresql|mysql|sqlite|mongo|mongodb|redis|supabase|neon|csv|pandas|dataframe|analytics|bigquery|duckdb|warehouse|etl|database|db|jupyter)\b", re.I)),
    ("browser-scraping", "Browser & Scraping", re.compile(r"\b(browser|playwright|puppeteer|selenium|chrome|chromium|devtools|scrap(?:e|ing|er)|crawl(?:er|ing)?|firecrawl|headless|web[- ]automation)\b", re.I)),
    ("git-github", "Git & GitHub", re.compile(r"\b(git|github|gitlab|bitbucket|pull[- ]request|commit|repo(?:sitory)?|branch|issue|changelog|worktree)\b", re.I)),
    ("code-review", "Code Review & Refactor", re.compile(r"\b(code[- ]?review|pr[- ]?review|refactor(?:ing)?|clean[- ]?code|lint(?:er)?|eslint|ruff|sonarqube|static[- ]analysis|tech[- ]debt|review(?:er)?)\b", re.I)),
    ("perf-optimization", "App Optimization", re.compile(r"\b(optimi[sz](?:e|er|ation)|performance|profil(?:e|er|ing)|lighthouse|core[- ]web[- ]vitals|bundle[- ]size|latency|caching|memory[- ]leak|speedup|benchmark)\b", re.I)),
    ("frontend-ui", "Frontend & UI", re.compile(r"\b(react|next\.?js|vue|svelte|angular|tailwind|css|html|ui|ux|component|frontend|vite|design[- ]system|astro|remix)\b", re.I)),
    ("backend-api", "Backend & APIs", re.compile(r"\b(fastapi|django|flask|express|hono|nestjs|spring|graphql|grpc|rest[- ]api|openapi|swagger|postman|webhook|microservice|backend|node\.?js|python)\b", re.I)),
    ("mobile-apps", "Mobile Apps", re.compile(r"\b(android|ios|swift|swiftui|kotlin|flutter|dart|react[- ]native|expo|xcode|mobile|apk|app[- ]store)\b", re.I)),
    ("testing-qa", "Testing & QA", re.compile(r"\b(test(?:ing|s)?|pytest|jest|vitest|cypress|qa|debug(?:ger|ging)?|coverage|e2e|mutation[- ]test|fuzz)\b", re.I)),
    ("security-audit", "Security & Audit", re.compile(r"\b(security|audit|vuln(?:erability)?|pentest|scan(?:ner)?|owasp|secret|auth|oauth|cve|malware|bughunt|bug[- ]hunt|compliance|forensic)\b", re.I)),
    ("devops-cloud", "DevOps & Cloud", re.compile(r"\b(docker|kubernetes|k8s|terraform|aws|azure|gcp|cloudflare|vercel|netlify|ci/?cd|deploy|devops|infra|linux|ssh|monitor|prometheus|grafana|sentry|datadog)\b", re.I)),
    ("search-rag", "Search & RAG", re.compile(r"\b(search|rag|vector|embedding|memory|knowledge|qdrant|pinecone|weaviate|semantic|tavily|brave|exa|perplexity|context|retrieval)\b", re.I)),
    ("ai-ml-llm", "AI, ML & Agents", re.compile(r"\b(llm|prompt[- ]engineering|fine[- ]tun|pytorch|tensorflow|scikit|machine[- ]learning|deep[- ]learning|transformer|langchain|langgraph|autogen|crewai|agentic|eval(?:s|uation)?|mcp)\b", re.I)),
    ("game-dev", "Game Development", re.compile(r"\b(game[- ]?dev|gamedev|unity|godot|unreal|ue5|phaser|bevy|roblox|pixi(?:js)?|sprite|tilemap|shader|game[- ]engine|rpg|platformer|roguelike|ebitengine|love2d|defold)\b", re.I)),
    ("science-bio", "Science & Research", re.compile(r"\b(science|scientific|biology|bioinformatics|chemistry|cheminformatics|protein|alphafold|rdkit|genomic|clinical|pubmed|arxiv|biorxiv|research|paper|physics|math|latex|citation)\b", re.I)),
    ("video-editing", "Video Editing", re.compile(r"\b(video|ffmpeg|remotion|subtitle|caption|movie|editing|editor|cinema|motion[- ]graphics|storyboard|timeline|youtube|tiktok|reels|animation|gif)\b", re.I)),
    ("audio-music", "Audio & Voice", re.compile(r"\b(audio|music|whisper|tts|text[- ]to[- ]speech|voice|speech|podcast|midi|spotify|elevenlabs|transcrib(?:e|ing)|sound|sfx)\b", re.I)),
    ("graphics-3d", "Graphics, Design & 3D", re.compile(r"\b(graphic(?:s)?|photoshop|illustrator|canva|figma|blender|3d|cad|svg|draw\.?io|diagram|logo|poster|excalidraw|mermaid|lottie|comfyui|image[- ]gen|visual)\b", re.I)),
    ("writing-marketing", "Writing, SEO & Marketing", re.compile(r"\b(writing|copywriting|blog|seo|marketing|content|newsletter|article|story|proofread|translate|translation|brand|ads|campaign|ecommerce|shopify)\b", re.I)),
    ("comms-productivity", "Comms & Productivity", re.compile(r"\b(slack|discord|telegram|email|gmail|calendar|jira|linear|asana|trello|zoom|teams|whatsapp|twitter|reddit|social|n8n|zapier|workflow|task|schedule)\b", re.I)),
    ("finance-payments", "Finance & Payments", re.compile(r"\b(stripe|payment|finance|financial|stock|crypto|bitcoin|trading|accounting|billing|tax|portfolio|bank|fintech|budget)\b", re.I)),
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
