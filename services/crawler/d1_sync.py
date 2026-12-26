"""Multi-source, all-category SkillHub crawler & static scanner syncing directly to Cloudflare D1.

Sources supported:
  - GitHub Search API (25+ category queries covering skills & MCP servers, paginated)
  - Curated Awesome Lists (official GitHub API README fetch, extracts owner/repo links)
  - Official MCP Registry (https://registry.modelcontextprotocol.io/v0/servers, paginated)
  - npm Registry (keywords:mcp-server, keywords:agent-skill, paginated)

Safety & scale guarantees:
  - Official APIs only; never scrapes HTML; never executes crawled code.
  - Fetches GET /v1/worker/known-versions first to skip already-indexed unchanged repos.
  - Safe archive extraction (max 25 MiB, zip-bomb ratio checks, blocks symlinks & traversal).
  - Caps stored findings to the top 50 highest-severity signals per repo to respect D1 free-tier write limits.
  - Concurrent tarball scanning with ThreadPoolExecutor.
"""

from __future__ import annotations

import argparse
import base64
import os
import re
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

import httpx

from services.common.seed import _FIXTURE_CATALOG, REPO_ROOT
from services.crawler.categorizer import classify_categories
from services.crawler.discovery import extract_github_repos_from_markdown
from services.crawler.github_client import GitHubClient
from services.crawler.metadata import parse_skill_metadata
from services.crawler.safe_extract import UnsafeArchiveError, compute_tree_hash, safe_extract_tar
from services.scanner.rules_engine import scan_directory
from services.scanner.scoring import load_ruleset_config

_SEVERITY_RANK = {"critical": 0, "high": 1, "medium": 2, "low": 3, "info": 4}
_NON_REPO_OWNERS = {
    "topics", "features", "marketplace", "pricing", "enterprise", "explore",
    "sponsors", "settings", "orgs", "about", "login", "signup", "notifications",
    "search", "site", "security", "collections", "events", "trending", "apps",
    "issues", "pulls", "discussions", "actions", "blog",
}
_GITHUB_REPO_RE = re.compile(r"https://github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+)")

# Broad multi-category discovery queries across skills & MCP servers
GITHUB_CATEGORY_QUERIES: list[tuple[str, str]] = [
    # Core skill ecosystems
    ("filename:SKILL.md", "skill"),
    ("topic:claude-skills", "skill"),
    ("topic:agent-skills", "skill"),
    ("topic:ai-agent-skills", "skill"),
    ("topic:codex-skills", "skill"),
    ("topic:cursor-rules", "skill"),
    # Skill categories (code, backend, mobile, optimization, review)
    ("SKILL.md pdf OR excel OR csv OR powerpoint OR pptx", "skill"),
    ("SKILL.md database OR sql OR postgres OR sqlite OR duckdb", "skill"),
    ("SKILL.md browser OR playwright OR scraping OR firecrawl", "skill"),
    ("SKILL.md github OR git OR pr OR changelog", "skill"),
    ("SKILL.md react OR nextjs OR frontend OR tailwind", "skill"),
    ("SKILL.md python OR fastapi OR django OR flask OR uv", "skill"),
    ("SKILL.md android OR ios OR swift OR kotlin OR flutter", "skill"),
    ("SKILL.md testing OR qa OR debug OR playwright OR pytest", "skill"),
    ("SKILL.md \"code review\" OR refactor OR \"clean code\" OR lint", "skill"),
    ("SKILL.md performance OR optimization OR profiling OR lighthouse OR bundle", "skill"),
    ("SKILL.md security OR audit OR owasp OR pentest OR review", "skill"),
    ("SKILL.md devops OR docker OR kubernetes OR cloudflare OR aws", "skill"),
    ("SKILL.md docs OR markdown OR writing OR documentation", "skill"),
    ("SKILL.md data OR analytics OR research OR jupyter", "skill"),
    # Creative media: video editing, audio, graphics, 3D, design
    ("SKILL.md video OR ffmpeg OR remotion OR subtitle OR editing", "skill"),
    ("SKILL.md audio OR music OR whisper OR tts OR voice OR podcast", "skill"),
    ("SKILL.md graphic OR photoshop OR illustrator OR canva OR logo OR poster OR lottie", "skill"),
    ("SKILL.md figma OR blender OR 3d OR cad OR shader OR animation", "skill"),
    # Game development
    ("SKILL.md game OR unity OR godot OR unreal OR phaser OR bevy OR roblox", "skill"),
    ("topic:unity-mcp OR topic:godot-mcp OR topic:blender-mcp", "mcp_server"),
    # Science, biology, chemistry, math, academic research
    ("SKILL.md science OR biology OR chemistry OR physics OR math", "skill"),
    ("SKILL.md arxiv OR pubmed OR paper OR literature OR bioinformatics", "skill"),
    # Writing, SEO, marketing, automation, legal, education
    ("SKILL.md seo OR marketing OR copywriting OR blog OR newsletter", "skill"),
    ("SKILL.md prompt OR \"prompt engineering\" OR langchain OR langgraph OR eval", "skill"),
    ("SKILL.md n8n OR zapier OR automation OR workflow OR slack OR notion", "skill"),
    ("SKILL.md legal OR contract OR finance OR accounting OR education", "skill"),
    # Core MCP server ecosystems
    ("topic:mcp-server", "mcp_server"),
    ("topic:model-context-protocol", "mcp_server"),
    ("topic:fastmcp", "mcp_server"),
    # MCP categories
    ("mcp server postgres OR sqlite OR mysql OR mongodb OR duckdb", "mcp_server"),
    ("mcp server browser OR puppeteer OR playwright OR firecrawl", "mcp_server"),
    ("mcp server slack OR discord OR email OR calendar OR notion OR linear", "mcp_server"),
    ("mcp server search OR web OR fetch OR crawl OR tavily OR exa", "mcp_server"),
    ("mcp server filesystem OR git OR github OR gitlab", "mcp_server"),
    ("mcp server memory OR rag OR vector OR knowledge OR qdrant", "mcp_server"),
    ("mcp server aws OR cloudflare OR gcp OR azure OR docker OR kubernetes", "mcp_server"),
    ("mcp server finance OR stripe OR crypto OR stock OR shopify", "mcp_server"),
    ("mcp server figma OR canva OR photoshop OR image OR comfyui OR blender", "mcp_server"),
    ("mcp server ffmpeg OR video OR audio OR whisper OR youtube OR spotify", "mcp_server"),
    ("mcp server unity OR godot OR unreal OR roblox OR game", "mcp_server"),
    ("mcp server arxiv OR pubmed OR scholarly OR chemistry OR biology OR science", "mcp_server"),
    ("mcp server lighthouse OR performance OR sentry OR datadog OR grafana", "mcp_server"),
    ("mcp server postman OR openapi OR graphql OR python OR fastapi", "mcp_server"),
    ("mcp server n8n OR zapier OR airbnb OR maps OR weather", "mcp_server"),
    ("mcp server \"code review\" OR eslint OR sonar OR security OR semgrep", "mcp_server"),
]

AWESOME_LIST_REPOS: list[tuple[str, str]] = [
    ("modelcontextprotocol/servers", "mcp_server"),
    ("punkpeye/awesome-mcp-servers", "mcp_server"),
    ("wong2/awesome-mcp-servers", "mcp_server"),
    ("appcypher/awesome-mcp-servers", "mcp_server"),
    ("ComposioHQ/awesome-claude-skills", "skill"),
    ("VoltAgent/awesome-agent-skills", "skill"),
    ("travisvn/awesome-claude-skills", "skill"),
    ("hesreallyhim/awesome-claude-code", "skill"),
    ("PatrickJS/awesome-cursorrules", "skill"),
]

_GENERIC_SKILL_NAMES = {
    "image", "images", "document", "docs", "doc", "pdf", "data", "code", "skill", "skills",
    "agent", "agents", "helper", "tool", "tools", "main", "index", "app", "api", "web",
    "ui", "ux", "test", "tests", "search", "memory", "git", "github", "video", "audio",
    "design", "review", "optimize", "server", "mcp", "default", "unnamed-skill", "claude",
    "codex", "cursor", "setup", "init", "build", "run", "utils", "common", "core", "general",
    "workflow", "guide", "assistant", "bot", "chat",
}


def _resolve_display_name(meta_name: str, full_name: str, has_root_skill_md: bool) -> str:
    """Ensure repo titles stay relevant and non-generic (e.g., visual-skills instead of 'image')."""
    repo_name = full_name.split("/")[-1].strip()
    clean_meta = (meta_name or "").strip()
    if not clean_meta:
        return repo_name
    low = clean_meta.lower()
    if low in _GENERIC_SKILL_NAMES or len(clean_meta) < 4:
        return repo_name
    if not has_root_skill_md and len(clean_meta) < 8 and repo_name and repo_name.lower() != low:
        return repo_name
    return clean_meta


def _normalize_repo_slug(owner: str, repo: str) -> str | None:
    owner_clean = owner.strip()
    repo_clean = repo.strip().rstrip(").,#/").removesuffix(".git")
    if not owner_clean or not repo_clean:
        return None
    if owner_clean.lower() in _NON_REPO_OWNERS:
        return None
    if repo_clean.lower() in {"issues", "pulls", "wiki", "discussions", "releases", "actions", "blob", "tree"}:
        return None
    return f"{owner_clean}/{repo_clean}"


def build_golden_payloads() -> list[dict[str, Any]]:
    payloads: list[dict[str, Any]] = []
    for item in _FIXTURE_CATALOG:
        fixture_dir = REPO_ROOT / item["path"]
        if not fixture_dir.is_dir():
            continue
        meta = parse_skill_metadata(fixture_dir, fallback_name=fixture_dir.name)
        scan = scan_directory(fixture_dir, declared_tools=meta.declared_tools)
        tree_hash = compute_tree_hash(fixture_dir)
        payloads.append(
            {
                "source": item["source"],
                "source_id": item["source_id"],
                "kind": item["kind"],
                "name": meta.name,
                "description": meta.description,
                "license": meta.license,
                "homepage": f"https://github.com/{item['source_id']}" if item["source"] == "github" else None,
                "stars": item["stars"],
                "categories": classify_categories(
                    name=meta.name,
                    source_id=item["source_id"],
                    description=meta.description,
                    summary=item["summary"],
                    declared_tools=meta.declared_tools,
                ),
                "commit_sha": item["commit_sha"],
                "tag": item["tag"],
                "tree_hash": tree_hash,
                "size_bytes": scan.bytes_scanned,
                "file_count": scan.files_scanned,
                "declared_tools": meta.declared_tools,
                "scanner_version": scan.scanner_version,
                "ruleset_version": scan.ruleset_version,
                "safety_score": scan.safety_score,
                "safety_grade": scan.safety_grade,
                "permissions": scan.permissions,
                "summary": item["summary"],
                "findings": [f.to_dict() for f in scan.findings],
                "tasks": item.get("tasks", []),
                "scores": item.get("scores", []),
            }
        )
    return payloads


def fetch_known_versions(api_url: str, worker_token: str) -> dict[str, dict[str, Any]]:
    """Fetch already-indexed source_id -> latest commit_sha map for fast dedupe."""
    url = f"{api_url.rstrip('/')}/v1/worker/known-versions"
    try:
        resp = httpx.get(url, headers={"Authorization": f"Bearer {worker_token}"}, timeout=20.0)
        if resp.status_code == 200:
            data = resp.json()
            print(f"Loaded {data.get('count', 0)} existing skill(s) from D1 for dedupe.")
            return data.get("known", {})
    except httpx.HTTPError as exc:
        print(f"WARN: could not fetch known versions ({exc}); proceeding without remote dedupe.", file=sys.stderr)
    return {}


def discover_all_candidates(
    *,
    token: str,
    contact_email: str,
    max_pages_per_query: int = 2,
    include_github_search: bool = True,
    include_awesome_lists: bool = True,
    include_mcp_registry: bool = True,
    include_npm: bool = True,
    custom_query: str | None = None,
    custom_kind: str = "mcp_server",
    max_candidates: int = 1000,
) -> list[dict[str, Any]]:
    """Aggregate unique GitHub candidate repos from search, awesome lists, MCP Registry, and npm."""
    seen: dict[str, dict[str, Any]] = {}

    def add_candidate(slug: str, kind: str, **meta: Any) -> None:
        key = slug.lower()
        existing = seen.get(key)
        if existing:
            # Prefer mcp_server label if any source classifies it as MCP
            if kind == "mcp_server":
                existing["kind"] = "mcp_server"
            if meta.get("stars", 0) > existing.get("stars", 0):
                existing["stars"] = meta["stars"]
            if not existing.get("description") and meta.get("description"):
                existing["description"] = meta["description"]
            return
        seen[key] = {
            "source_id": slug,
            "kind": kind,
            "name": meta.get("name") or slug.split("/")[-1],
            "description": meta.get("description"),
            "license": meta.get("license"),
            "homepage": meta.get("homepage") or f"https://github.com/{slug}",
            "stars": int(meta.get("stars") or 0),
            "default_branch": meta.get("default_branch"),
        }

    gh = GitHubClient(token=token, contact_email=contact_email, max_retries=2)
    try:
        if custom_query:
            queries = [(custom_query, custom_kind)]
        elif include_github_search:
            queries = GITHUB_CATEGORY_QUERIES
        else:
            queries = []

        # 1. GitHub Search (paginated across all categories)
        for query, kind in queries:
            if len(seen) >= max_candidates * 2:
                break
            for page in range(1, max_pages_per_query + 1):
                try:
                    resp = gh.get_json(
                        "/search/repositories",
                        params={"q": query, "sort": "stars", "order": "desc", "page": page, "per_page": 100},
                    )
                    items = (resp.data or {}).get("items", []) or []
                    for item in items:
                        full_name = item.get("full_name")
                        if not full_name:
                            continue
                        spdx = (item.get("license") or {}).get("spdx_id")
                        add_candidate(
                            full_name,
                            kind,
                            name=item.get("name"),
                            description=item.get("description"),
                            license=None if spdx == "NOASSERTION" else spdx,
                            homepage=item.get("html_url"),
                            stars=int(item.get("stargazers_count") or 0),
                            default_branch=item.get("default_branch"),
                        )
                    print(f"DISCOVER github[{query}] p{page}: +{len(items)} (unique={len(seen)})")
                    if len(items) < 100:
                        break
                except Exception as exc:
                    print(f"WARN github search '{query}' p{page}: {exc}", file=sys.stderr)
                    break

        # 2. Awesome Lists (README fetched via official GitHub API)
        if include_awesome_lists and not custom_query:
            for list_repo, kind in AWESOME_LIST_REPOS:
                try:
                    resp = gh.get_json(f"/repos/{list_repo}/readme")
                    encoded = (resp.data or {}).get("content", "")
                    if not encoded:
                        continue
                    readme_md = base64.b64decode(encoded).decode("utf-8", errors="ignore")
                    found = 0
                    for raw_slug in extract_github_repos_from_markdown(readme_md):
                        parts = raw_slug.split("/", 1)
                        if len(parts) != 2:
                            continue
                        norm = _normalize_repo_slug(parts[0], parts[1])
                        if norm and norm.lower() != list_repo.lower():
                            add_candidate(norm, kind)
                            found += 1
                    print(f"DISCOVER awesome[{list_repo}]: {found} links (unique={len(seen)})")
                except Exception as exc:
                    print(f"WARN awesome list {list_repo}: {exc}", file=sys.stderr)
    finally:
        gh.close()

    # 3. Official MCP Registry (paginated)
    if include_mcp_registry and not custom_query:
        cursor: str | None = None
        with httpx.Client(timeout=20.0) as client:
            for page in range(1, 11):
                try:
                    params: dict[str, Any] = {"limit": 100}
                    if cursor:
                        params["cursor"] = cursor
                    resp = client.get("https://registry.modelcontextprotocol.io/v0/servers", params=params)
                    if resp.status_code != 200:
                        break
                    data = resp.json()
                    servers = data.get("servers", []) or []
                    added = 0
                    for entry in servers:
                        srv = entry.get("server") or entry
                        repo_url = ((srv.get("repository") or {}).get("url") or "")
                        match = _GITHUB_REPO_RE.search(repo_url)
                        if match:
                            norm = _normalize_repo_slug(match.group(1), match.group(2))
                            if norm:
                                add_candidate(
                                    norm,
                                    "mcp_server",
                                    name=(srv.get("name") or "").split("/")[-1] or None,
                                    description=srv.get("description"),
                                    homepage=repo_url,
                                )
                                added += 1
                    print(f"DISCOVER mcp-registry p{page}: +{added} GitHub repos (unique={len(seen)})")
                    cursor = (data.get("metadata") or {}).get("nextCursor")
                    if not cursor or not servers:
                        break
                except httpx.HTTPError as exc:
                    print(f"WARN mcp-registry p{page}: {exc}", file=sys.stderr)
                    break

    # 4. npm Registry (paginated)
    if include_npm and not custom_query:
        with httpx.Client(timeout=20.0) as client:
            for query in ("keywords:mcp-server", "keywords:model-context-protocol", "keywords:agent-skill"):
                default_kind = "skill" if "skill" in query else "mcp_server"
                for offset in (0, 100, 200):
                    try:
                        resp = client.get(
                            "https://registry.npmjs.org/-/v1/search",
                            params={"text": query, "size": 100, "from": offset},
                        )
                        if resp.status_code != 200:
                            break
                        objs = resp.json().get("objects", []) or []
                        added = 0
                        for obj in objs:
                            pkg = obj.get("package") or {}
                            repo_link = ((pkg.get("links") or {}).get("repository") or "")
                            match = _GITHUB_REPO_RE.search(repo_link)
                            if match:
                                norm = _normalize_repo_slug(match.group(1), match.group(2))
                                if norm:
                                    add_candidate(
                                        norm,
                                        default_kind,
                                        name=pkg.get("name"),
                                        description=pkg.get("description"),
                                        homepage=(pkg.get("links") or {}).get("npm") or f"https://github.com/{norm}",
                                    )
                                    added += 1
                        print(f"DISCOVER npm[{query}] from={offset}: +{added} (unique={len(seen)})")
                        if len(objs) < 100:
                            break
                    except httpx.HTTPError as exc:
                        print(f"WARN npm '{query}': {exc}", file=sys.stderr)
                        break

    # Prioritize highest-star repos and entries with metadata first
    ordered = sorted(seen.values(), key=lambda c: (c.get("stars", 0), 1 if c.get("description") else 0), reverse=True)
    return ordered


def _extract_plain_summary(root_dir: str, fallback: str | None = None) -> str | None:
    """Build a crisp 2-line plain-English summary from SKILL.md or README.md (no LLM required)."""
    base = Path(root_dir)
    for name in ("SKILL.md", "skill.md", "README.md", "readme.md"):
        doc = base / name
        if not doc.is_file():
            continue
        raw = doc.read_text(encoding="utf-8", errors="ignore")[:8000]
        raw = re.sub(r"^---\s*\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)", "", raw)
        raw = re.sub(r"```[\s\S]*?```", "", raw)
        raw = re.sub(r"<!--[\s\S]*?-->", "", raw)
        raw = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", raw)
        raw = re.sub(r"\[([^\]]*)\]\s*\([^)]*\)", r"\1", raw)
        raw = re.sub(r"\(\s*https?://[^)\s]+\s*\)", "", raw)
        raw = re.sub(r"\*\*([^*]+)\*\*", r"\1", raw)
        raw = re.sub(r"__([^_]+)__", r"\1", raw)
        raw = re.sub(r"`([^`]+)`", r"\1", raw)
        raw = re.sub(r"<[^>]+>", "", raw)
        for block in re.split(r"\r?\n\s*\r?\n", raw):
            line = " ".join(
                ln.strip() for ln in block.splitlines()
                if ln.strip() and not ln.strip().startswith(("#", "|", ">", "-", "*", "`", "[!"))
            )
            line = re.sub(r"\[\s*\]", "", line)
            line = re.sub(r"\s+", " ", line).strip()
            if len(line) >= 30 and re.search(r"[A-Za-z]{4,}", line):
                return line[:260].rstrip() + ("..." if len(line) > 260 else "")
    return fallback[:260] if fallback else None


def _fetch_repo_metadata(gh: GitHubClient, full_name: str) -> dict[str, Any] | None:
    """Fetch authoritative GitHub repo metadata (stars, description, license, canonical casing)."""
    try:
        resp = gh.get_json(f"/repos/{full_name}")
        data = resp.data
        if not isinstance(data, dict) or not data.get("full_name"):
            return None
        spdx = (data.get("license") or {}).get("spdx_id")
        return {
            "source_id": data["full_name"],
            "stars": int(data.get("stargazers_count") or 0),
            "description": (data.get("description") or "").strip()[:1900] or None,
            "license": None if spdx in (None, "NOASSERTION") else spdx,
            "homepage": data.get("html_url") or f"https://github.com/{data['full_name']}",
            "default_branch": data.get("default_branch"),
        }
    except Exception:
        return None


def _scan_one_candidate(
    candidate: dict[str, Any],
    *,
    known: dict[str, dict[str, Any]],
    token: str,
    contact_email: str,
    max_archive_bytes: int,
    max_findings: int,
    force_rescan: bool,
    target_scanner_version: str = "1.0.0",
    target_ruleset_version: str = "1.1.0",
) -> tuple[str, dict[str, Any] | None, str]:
    full_name = candidate["source_id"]
    key = f"github:{full_name.lower()}"
    existing = known.get(key)

    gh = GitHubClient(token=token, contact_email=contact_email, max_retries=2)
    try:
        # Enrich missing stars/description/license/canonical casing from official GitHub REST API
        repo_meta: dict[str, Any] | None = None
        stars = int(candidate.get("stars") or (existing.get("stars") if existing else 0) or 0)
        desc_cand = candidate.get("description")
        lic_cand = candidate.get("license")
        default_branch = candidate.get("default_branch")
        if stars == 0 or not desc_cand or not lic_cand:
            repo_meta = _fetch_repo_metadata(gh, full_name)
            if repo_meta:
                full_name = repo_meta["source_id"]
                stars = repo_meta["stars"] if repo_meta["stars"] > 0 else stars
                desc_cand = desc_cand or repo_meta["description"]
                lic_cand = lic_cand or repo_meta["license"]
                default_branch = default_branch or repo_meta["default_branch"]

        sha, tag = gh.resolve_head_sha(full_name, branch=default_branch)
        version_current = bool(
            existing
            and existing.get("commit_sha") == sha
            and existing.get("scanner_version") == target_scanner_version
            and existing.get("ruleset_version") == target_ruleset_version
        )
        if not force_rescan and version_current:
            return full_name, None, f"unchanged@{sha[:8]} (rules v{target_ruleset_version})"

        tar_bytes = gh.download_tarball(full_name, sha, max_bytes=max_archive_bytes)
        with tempfile.TemporaryDirectory(prefix="skillhub-d1-scan-") as tmp:
            extracted = safe_extract_tar(
                tar_bytes,
                tmp,
                max_archive_bytes=max_archive_bytes,
                strip_top_dir=True,
            )
            meta = parse_skill_metadata(tmp, fallback_name=candidate.get("name") or full_name.split("/")[-1])
            has_root_skill_md = (Path(tmp) / "SKILL.md").is_file() or (Path(tmp) / "skill.md").is_file()
            display_name = _resolve_display_name(meta.name, full_name, has_root_skill_md)
            scan = scan_directory(tmp, declared_tools=meta.declared_tools)

            # Fix: never let default meta.kind="skill" overwrite an explicit MCP server classification
            is_mcp = (
                meta.kind == "mcp_server"
                or candidate.get("kind") == "mcp_server"
                or "mcp" in full_name.lower()
                or "mcp" in display_name.lower()
            )
            resolved_kind = "mcp_server" if is_mcp else "skill"

            # Keep top N highest-severity findings to protect D1 free-tier write quotas
            top_findings = sorted(
                scan.findings,
                key=lambda f: (_SEVERITY_RANK.get(f.severity, 9), f.rule_id, f.file_path, f.line),
            )[:max_findings]

            desc = desc_cand or meta.description
            summary = _extract_plain_summary(tmp, fallback=desc)
            categories = classify_categories(
                name=display_name,
                source_id=full_name,
                description=desc,
                summary=summary,
                declared_tools=meta.declared_tools,
            )
            payload = {
                "source": "github",
                "source_id": full_name,
                "kind": resolved_kind,
                "name": display_name,
                "description": (desc or "")[:1900] or None,
                "license": lic_cand or meta.license,
                "homepage": (repo_meta or {}).get("homepage") or candidate.get("homepage") or f"https://github.com/{full_name}",
                "stars": stars,
                "categories": categories,
                "commit_sha": sha,
                "tag": tag,
                "tree_hash": extracted.tree_hash,
                "size_bytes": extracted.total_bytes,
                "file_count": extracted.file_count,
                "declared_tools": meta.declared_tools,
                "scanner_version": scan.scanner_version,
                "ruleset_version": scan.ruleset_version,
                "safety_score": scan.safety_score,
                "safety_grade": scan.safety_grade,
                "permissions": scan.permissions,
                "summary": summary,
                "findings": [f.to_dict() for f in top_findings],
                "tasks": [],
                "scores": [],
            }
            return full_name, payload, f"{resolved_kind} {scan.safety_grade} {scan.safety_score}/100 ({len(scan.findings)} findings)"
    except (UnsafeArchiveError, ValueError, KeyError, httpx.HTTPError) as exc:
        return full_name, None, f"SKIP: {exc}"
    finally:
        gh.close()


def push_payloads(api_url: str, worker_token: str, payloads: list[dict[str, Any]]) -> int:
    url = f"{api_url.rstrip('/')}/v1/worker/ingest"
    headers = {"Authorization": f"Bearer {worker_token}", "Content-Type": "application/json"}
    pushed = 0
    failed = 0
    with httpx.Client(timeout=30.0) as client:
        for payload in payloads:
            resp = client.post(url, headers=headers, json=payload)
            if resp.status_code not in (200, 201):
                print(f"FAIL {payload['source_id']}: {resp.status_code} {resp.text[:200]}", file=sys.stderr)
                failed += 1
                continue
            print(f"INGEST {payload['source_id']} [{payload['kind']}] ({payload['safety_grade']} {payload['safety_score']}/100)")
            pushed += 1
    print(f"Done: synced {pushed} version(s), failed {failed}.")
    return 0 if pushed > 0 or failed == 0 else 1


def _notify_regression(source_id: str, commit_sha: str, grade: str, webhook_url: str) -> None:
    if not webhook_url:
        return
    try:
        httpx.post(
            webhook_url,
            json={
                "content": f"[SkillHub][ALERT] Grade regression on `{source_id}`@{commit_sha[:8]} -> **{grade.upper()}**",
            },
            timeout=5.0,
        )
    except httpx.HTTPError:
        pass


def run_metadata_backfill(
    *,
    api_url: str,
    worker_token: str,
    token: str,
    contact_email: str,
    max_repos: int,
    workers: int,
) -> int:
    """Backfill authoritative GitHub stars, description, and license for existing D1 repos missing metadata."""
    known = fetch_known_versions(api_url, worker_token)
    targets: list[str] = []
    for key, info in known.items():
        if not key.startswith("github:"):
            continue
        source_id = str(info.get("source_id") or key.split(":", 1)[1])
        if source_id.lower().startswith("skillhub-demo/"):
            continue
        needs_meta = (
            int(info.get("stars") or 0) == 0
            or not info.get("has_description")
            or not info.get("has_license")
        )
        if needs_meta:
            targets.append(source_id)

    batch = targets[:max_repos]
    print(f"Metadata backfill: {len(targets)} repo(s) missing stars/description/license | fetching {len(batch)}")
    if not batch:
        return 0

    def fetch_one(slug: str) -> dict[str, Any] | None:
        gh = GitHubClient(token=token, contact_email=contact_email, max_retries=1)
        try:
            meta = _fetch_repo_metadata(gh, slug)
            if not meta:
                return None
            return {
                "source": "github",
                "source_id": slug,
                "stars": meta["stars"],
                "description": meta["description"],
                "license": meta["license"],
                "homepage": meta["homepage"],
            }
        finally:
            gh.close()

    updates: list[dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for res in pool.map(fetch_one, batch):
            if res is not None:
                updates.append(res)

    print(f"Fetched metadata for {len(updates)}/{len(batch)} repo(s); syncing to D1...")
    url = f"{api_url.rstrip('/')}/v1/worker/update-metadata"
    headers = {"Authorization": f"Bearer {worker_token}", "Content-Type": "application/json"}
    updated_total = 0
    with httpx.Client(timeout=30.0) as client:
        for i in range(0, len(updates), 50):
            chunk = updates[i : i + 50]
            resp = client.post(url, headers=headers, json={"items": chunk})
            if resp.status_code == 200:
                updated_total += int(resp.json().get("updated", 0))
            else:
                print(f"WARN update-metadata HTTP {resp.status_code}: {resp.text[:200]}", file=sys.stderr)

    print(f"Metadata backfill complete: updated {updated_total} row(s).")
    return 0


def run_drift_and_outdated_check(
    *,
    api_url: str,
    worker_token: str,
    token: str,
    contact_email: str,
    max_checks: int,
    workers: int,
    max_archive_mb: int,
    max_findings: int,
    webhook_url: str = "",
) -> int:
    """Automatically check existing GitHub repos for new commits OR outdated ruleset/scanner versions."""
    cfg = load_ruleset_config()
    target_scanner = str(cfg.get("scanner_version", "1.0.0"))
    target_ruleset = str(cfg.get("ruleset_version", "1.1.0"))
    known = fetch_known_versions(api_url, worker_token)

    candidates: list[dict[str, Any]] = []
    outdated_count = 0
    for key, info in known.items():
        if not key.startswith("github:"):
            continue
        source_id = str(info.get("source_id") or key.split(":", 1)[1])
        if source_id.lower().startswith("skillhub-demo/"):
            continue
        is_outdated = (
            info.get("scanner_version") != target_scanner
            or info.get("ruleset_version") != target_ruleset
        )
        if is_outdated:
            outdated_count += 1
        candidates.append(
            {
                "source_id": source_id,
                "kind": "mcp_server" if "mcp" in source_id.lower() else "skill",
                "name": source_id.split("/")[-1],
                "stars": int(info.get("stars") or 0),
                "is_outdated": is_outdated,
            }
        )

    # Prioritize outdated ruleset/scanner versions first, then drift checks
    candidates.sort(key=lambda c: (0 if c["is_outdated"] else 1, c["source_id"]))
    batch = candidates[:max_checks]
    print(f"Drift check: {len(candidates)} GitHub repo(s) tracked | {outdated_count} outdated (target rules v{target_ruleset}) | checking {len(batch)}")
    if not batch:
        return 0

    max_archive_bytes = max_archive_mb * 1024 * 1024
    url = f"{api_url.rstrip('/')}/v1/worker/ingest"
    headers = {"Authorization": f"Bearer {worker_token}", "Content-Type": "application/json"}
    updated = 0
    unchanged = 0
    regressions = 0

    with ThreadPoolExecutor(max_workers=workers) as pool, httpx.Client(timeout=30.0) as client:
        futures = [
            pool.submit(
                _scan_one_candidate,
                c,
                known=known,
                token=token,
                contact_email=contact_email,
                max_archive_bytes=max_archive_bytes,
                max_findings=max_findings,
                force_rescan=False,
                target_scanner_version=target_scanner,
                target_ruleset_version=target_ruleset,
            )
            for c in batch
        ]
        for fut in as_completed(futures):
            full_name, payload, status_msg = fut.result()
            if payload is None:
                unchanged += 1
                continue
            resp = client.post(url, headers=headers, json=payload)
            if resp.status_code in (200, 201):
                updated += 1
                res_json = resp.json()
                regressed = bool(res_json.get("grade_regression"))
                if regressed:
                    regressions += 1
                    _notify_regression(full_name, payload["commit_sha"], payload["safety_grade"], webhook_url)
                print(f"UPDATE {full_name}: {status_msg}{' [REGRESSION]' if regressed else ''}")
            else:
                print(f"FAIL   {full_name}: HTTP {resp.status_code} {resp.text[:200]}", file=sys.stderr)

    print(f"Drift check complete: updated={updated}, unchanged_or_skipped={unchanged}, regressions={regressions}.")
    return 0


def run_multi_source_crawl(
    *,
    api_url: str,
    worker_token: str,
    token: str,
    contact_email: str,
    max_repos: int,
    max_pages: int,
    workers: int,
    max_archive_mb: int,
    max_findings: int,
    force_rescan: bool,
    custom_query: str | None = None,
    custom_kind: str = "mcp_server",
    include_github_search: bool = True,
    include_awesome_lists: bool = True,
    include_mcp_registry: bool = True,
    include_npm: bool = True,
) -> int:
    known = {} if force_rescan else fetch_known_versions(api_url, worker_token)
    candidates = discover_all_candidates(
        token=token,
        contact_email=contact_email,
        max_pages_per_query=max_pages,
        include_github_search=include_github_search,
        include_awesome_lists=include_awesome_lists,
        include_mcp_registry=include_mcp_registry,
        include_npm=include_npm,
        custom_query=custom_query,
        custom_kind=custom_kind,
        max_candidates=max_repos,
    )

    # Pre-filter already-seen repos that we know exist so we prioritize brand-new discoveries
    if not force_rescan:
        unseen = [c for c in candidates if f"github:{c['source_id'].lower()}" not in known]
        already_known = [c for c in candidates if f"github:{c['source_id'].lower()}" in known]
        ordered = (unseen + already_known)[:max_repos]
        print(f"Candidates: {len(candidates)} total unique | {len(unseen)} brand-new | processing {len(ordered)} (limit={max_repos})")
    else:
        ordered = candidates[:max_repos]
        print(f"Candidates: {len(candidates)} total unique | force-rescanning {len(ordered)}")

    if not ordered:
        print("No candidates discovered.")
        return 0

    max_archive_bytes = max_archive_mb * 1024 * 1024
    cfg = load_ruleset_config()
    target_scanner = str(cfg.get("scanner_version", "1.0.0"))
    target_ruleset = str(cfg.get("ruleset_version", "1.1.0"))
    url = f"{api_url.rstrip('/')}/v1/worker/ingest"
    headers = {"Authorization": f"Bearer {worker_token}", "Content-Type": "application/json"}
    synced = 0
    skipped = 0
    failed = 0

    with ThreadPoolExecutor(max_workers=workers) as pool, httpx.Client(timeout=30.0) as client:
        futures = [
            pool.submit(
                _scan_one_candidate,
                c,
                known=known,
                token=token,
                contact_email=contact_email,
                max_archive_bytes=max_archive_bytes,
                max_findings=max_findings,
                force_rescan=force_rescan,
                target_scanner_version=target_scanner,
                target_ruleset_version=target_ruleset,
            )
            for c in ordered
        ]
        for fut in as_completed(futures):
            full_name, payload, status_msg = fut.result()
            if payload is None:
                skipped += 1
                print(f"SKIP   {full_name}: {status_msg}")
                continue
            resp = client.post(url, headers=headers, json=payload)
            if resp.status_code in (200, 201):
                synced += 1
                print(f"OK     {full_name}: {status_msg}")
            else:
                failed += 1
                print(f"FAIL   {full_name}: HTTP {resp.status_code} {resp.text[:200]}", file=sys.stderr)

    print(f"Crawl complete: synced={synced}, skipped={skipped}, failed={failed}.")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Multi-source SkillHub crawler & scanner -> Cloudflare D1")
    parser.add_argument("--api-url", default=os.getenv("SKILLHUB_API_URL", ""))
    parser.add_argument("--seed-golden", action="store_true", help="Scan golden/ and ingest into Worker D1")
    parser.add_argument("--backfill-meta", action="store_true", help="Backfill stars, description, and license from GitHub API")
    parser.add_argument("--check-drift", action="store_true", help="Re-scan stored GitHub repos with new commits or outdated ruleset versions")
    parser.add_argument("--all-sources", action="store_true", help="Crawl ALL categories across GitHub, awesome lists, MCP Registry, and npm")
    parser.add_argument("--crawl-github", action="store_true", help="Crawl a single GitHub query")
    parser.add_argument("--query", default=None, help="Optional custom GitHub search query")
    parser.add_argument("--kind", choices=["skill", "mcp_server"], default="mcp_server")
    parser.add_argument("--max-repos", "--limit", dest="max_repos", type=int, default=200, help="Max repositories to scan per run")
    parser.add_argument("--max-pages", type=int, default=2, help="Max GitHub Search pages (100/page) per category query")
    parser.add_argument("--workers", type=int, default=6, help="Concurrent fetch & scan threads")
    parser.add_argument("--max-archive-mb", type=int, default=25, help="Max tarball size in MiB")
    parser.add_argument("--max-findings", type=int, default=50, help="Max findings stored per repo (highest severity first)")
    parser.add_argument("--force-rescan", action="store_true", help="Re-scan even if commit SHA matches D1")
    args = parser.parse_args(argv)

    token = os.getenv("WORKER_API_TOKEN", "").strip()
    if not args.api_url or not token:
        parser.error("Provide --api-url (or SKILLHUB_API_URL) and set WORKER_API_TOKEN in environment.")
    if not args.seed_golden and not args.backfill_meta and not args.check_drift and not args.all_sources and not args.crawl_github:
        parser.error("Specify --seed-golden, --backfill-meta, --check-drift, --all-sources, and/or --crawl-github.")

    rc = 0
    if args.seed_golden:
        rc = push_payloads(args.api_url, token, build_golden_payloads())
    if args.backfill_meta:
        rc = run_metadata_backfill(
            api_url=args.api_url,
            worker_token=token,
            token=os.getenv("GITHUB_TOKEN", "").strip(),
            contact_email=os.getenv("CRAWLER_CONTACT_EMAIL", "maintainer@skillhub.example").strip(),
            max_repos=args.max_repos,
            workers=args.workers,
        )
    if args.check_drift:
        rc = run_drift_and_outdated_check(
            api_url=args.api_url,
            worker_token=token,
            token=os.getenv("GITHUB_TOKEN", "").strip(),
            contact_email=os.getenv("CRAWLER_CONTACT_EMAIL", "maintainer@skillhub.example").strip(),
            max_checks=args.max_repos,
            workers=args.workers,
            max_archive_mb=args.max_archive_mb,
            max_findings=args.max_findings,
            webhook_url=os.getenv("ALERT_WEBHOOK_URL", "").strip(),
        )
    if args.all_sources or args.crawl_github:
        rc = run_multi_source_crawl(
            api_url=args.api_url,
            worker_token=token,
            token=os.getenv("GITHUB_TOKEN", "").strip(),
            contact_email=os.getenv("CRAWLER_CONTACT_EMAIL", "maintainer@skillhub.example").strip(),
            max_repos=args.max_repos,
            max_pages=args.max_pages,
            workers=args.workers,
            max_archive_mb=args.max_archive_mb,
            max_findings=args.max_findings,
            force_rescan=args.force_rescan,
            custom_query=args.query if args.crawl_github and not args.all_sources else None,
            custom_kind=args.kind,
        )
    return rc


if __name__ == "__main__":
    raise SystemExit(main())
