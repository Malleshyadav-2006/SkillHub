"""Multi-source discovery adapters (GitHub Search, Official MCP Registry, npm, PyPI).

Stores resumable cursors in crawler_cursors so crashes resume cleanly instead of restarting.
"""

from __future__ import annotations

import re
from typing import Any

import httpx

from services.common.db import SQLiteRepository
from services.common.queue import make_dedupe_key
from services.crawler.github_client import GitHubClient

_GITHUB_URL_RE = re.compile(r"https://github\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)")


def extract_github_repos_from_markdown(markdown_text: str) -> list[str]:
    seen: set[str] = set()
    repos: list[str] = []
    for match in _GITHUB_URL_RE.finditer(markdown_text):
        slug = match.group(1).rstrip(").,#/").removesuffix(".git")
        if slug.lower() not in seen and slug.count("/") == 1:
            seen.add(slug.lower())
            repos.append(slug)
    return repos


def discover_github_repos(
    repo: SQLiteRepository,
    gh: GitHubClient,
    *,
    query: str = "topic:mcp-server",
    kind: str = "mcp_server",
    limit: int = 25,
) -> int:
    cursor_key = f"github:{query}"
    state = repo.get_cursor(cursor_key)
    page = int(state["cursor"]) if state and state.get("cursor", "").isdigit() else 1

    resp = gh.search_repositories(query, page=page, per_page=min(limit, 30))
    items = (resp.data or {}).get("items", []) if not resp.not_modified else []
    enqueued = 0
    for item in items[:limit]:
        full_name = item.get("full_name")
        if not full_name:
            continue
        skill = repo.upsert_skill(
            source="github",
            source_id=full_name,
            kind=kind,
            name=item.get("name") or full_name.split("/")[-1],
            description=item.get("description"),
            license_name=(item.get("license") or {}).get("spdx_id"),
            homepage=item.get("html_url"),
            stars=int(item.get("stargazers_count") or 0),
        )
        priority = max(1, 200 - min(199, int(skill.get("stars", 0)) // 100))
        job = repo.enqueue_job(
            job_type="fetch",
            payload={"source": "github", "source_id": full_name, "kind": kind},
            dedupe_key=make_dedupe_key("fetch", "github", full_name),
            priority=priority,
        )
        if job:
            enqueued += 1

    next_page = page + 1 if len(items) >= min(limit, 30) else 1
    repo.set_cursor(cursor_key, str(next_page), etag=resp.etag, metadata={"last_count": len(items)})
    return enqueued


def discover_mcp_registry(repo: SQLiteRepository, *, limit: int = 25) -> int:
    """Poll the official MCP Registry API (registry.modelcontextprotocol.io)."""
    state = repo.get_cursor("mcp-registry")
    params: dict[str, Any] = {"limit": limit}
    if state and state.get("cursor"):
        params["cursor"] = state["cursor"]

    with httpx.Client(timeout=20.0) as client:
        resp = client.get("https://registry.modelcontextprotocol.io/v0/servers", params=params)
        resp.raise_for_status()
        payload = resp.json()

    servers = payload.get("servers", []) or []
    enqueued = 0
    for entry in servers:
        name = entry.get("name") or (entry.get("server") or {}).get("name")
        if not name:
            continue
        desc = entry.get("description") or (entry.get("server") or {}).get("description")
        repo_url = ((entry.get("repository") or {}).get("url") or "")
        match = _GITHUB_URL_RE.search(repo_url)
        source = "github" if match else "mcp-registry"
        source_id = match.group(1).removesuffix(".git") if match else name
        repo.upsert_skill(
            source=source,
            source_id=source_id,
            kind="mcp_server",
            name=name.split("/")[-1],
            description=desc,
            homepage=repo_url or None,
        )
        if source == "github":
            job = repo.enqueue_job(
                job_type="fetch",
                payload={"source": source, "source_id": source_id, "kind": "mcp_server"},
                dedupe_key=make_dedupe_key("fetch", source, source_id),
            )
            if job:
                enqueued += 1

    next_cursor = ((payload.get("metadata") or {}).get("nextCursor")) or None
    repo.set_cursor("mcp-registry", next_cursor, metadata={"last_count": len(servers)})
    return enqueued


def discover_npm_packages(repo: SQLiteRepository, *, query: str = "keywords:mcp-server", size: int = 20) -> int:
    with httpx.Client(timeout=20.0) as client:
        resp = client.get("https://registry.npmjs.org/-/v1/search", params={"text": query, "size": size})
        resp.raise_for_status()
        objects = resp.json().get("objects", []) or []
    enqueued = 0
    for obj in objects:
        pkg = obj.get("package") or {}
        name = pkg.get("name")
        if not name:
            continue
        repo_link = ((pkg.get("links") or {}).get("repository") or "")
        match = _GITHUB_URL_RE.search(repo_link)
        if match:
            slug = match.group(1).removesuffix(".git")
            repo.upsert_skill(
                source="github",
                source_id=slug,
                kind="mcp_server",
                name=name,
                description=pkg.get("description"),
                homepage=(pkg.get("links") or {}).get("npm"),
            )
            if repo.enqueue_job(
                job_type="fetch",
                payload={"source": "github", "source_id": slug, "kind": "mcp_server"},
                dedupe_key=make_dedupe_key("fetch", "github", slug),
            ):
                enqueued += 1
    return enqueued


def discover_pypi_package(repo: SQLiteRepository, package_name: str) -> bool:
    """Resolve a PyPI package to its GitHub repository if declared."""
    with httpx.Client(timeout=20.0) as client:
        resp = client.get(f"https://pypi.org/pypi/{package_name}/json")
        if resp.status_code != 200:
            return False
        info = resp.json().get("info") or {}
    urls = " ".join(str(v) for v in (info.get("project_urls") or {}).values()) + " " + str(info.get("home_page") or "")
    match = _GITHUB_URL_RE.search(urls)
    if not match:
        return False
    slug = match.group(1).removesuffix(".git")
    repo.upsert_skill(
        source="github",
        source_id=slug,
        kind="mcp_server",
        name=package_name,
        description=info.get("summary"),
        license_name=info.get("license"),
        homepage=f"https://pypi.org/project/{package_name}/",
    )
    return repo.enqueue_job(
        job_type="fetch",
        payload={"source": "github", "source_id": slug, "kind": "mcp_server"},
        dedupe_key=make_dedupe_key("fetch", "github", slug),
    ) is not None
