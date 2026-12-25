"""Push real static safety scan results into the Cloudflare Worker + D1 API.

Supports:
  --seed-golden   Scan golden/ fixtures and ingest via POST /v1/worker/ingest
  --crawl-github  Discover public GitHub repos (official API only), safely extract tarballs
                  at pinned commit SHAs, scan statically without executing code, and ingest.
"""

from __future__ import annotations

import argparse
import os
import sys
import tempfile
from typing import Any

import httpx

from services.common.seed import _FIXTURE_CATALOG, REPO_ROOT
from services.crawler.github_client import GitHubClient
from services.crawler.metadata import parse_skill_metadata
from services.crawler.safe_extract import UnsafeArchiveError, compute_tree_hash, safe_extract_tar
from services.scanner.rules_engine import scan_directory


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


def crawl_and_scan_github(
    *,
    query: str,
    kind: str,
    limit: int,
    token: str = "",
    contact_email: str = "maintainer@skillhub.example",
) -> list[dict[str, Any]]:
    """Discover, pin SHA, safely extract, and statically scan public GitHub repositories."""
    gh = GitHubClient(token=token, contact_email=contact_email)
    payloads: list[dict[str, Any]] = []
    try:
        resp = gh.search_repositories(query, page=1, per_page=min(limit, 30))
        items = (resp.data or {}).get("items", [])[:limit]
        for item in items:
            full_name = item.get("full_name")
            if not full_name:
                continue
            try:
                sha, tag = gh.resolve_head_sha(full_name, branch=item.get("default_branch"))
                tar_bytes = gh.download_tarball(full_name, sha, max_bytes=15 * 1024 * 1024)
                with tempfile.TemporaryDirectory(prefix="skillhub-d1-scan-") as tmp:
                    extracted = safe_extract_tar(
                        tar_bytes,
                        tmp,
                        max_archive_bytes=15 * 1024 * 1024,
                        strip_top_dir=True,
                    )
                    meta = parse_skill_metadata(tmp, fallback_name=item.get("name") or full_name.split("/")[-1])
                    scan = scan_directory(tmp, declared_tools=meta.declared_tools)
                    resolved_kind = meta.kind if meta.kind else kind
                    spdx = (item.get("license") or {}).get("spdx_id")
                    desc = meta.description or item.get("description")
                    payloads.append(
                        {
                            "source": "github",
                            "source_id": full_name,
                            "kind": resolved_kind,
                            "name": meta.name,
                            "description": (desc or "")[:1900] or None,
                            "license": meta.license or (None if spdx == "NOASSERTION" else spdx),
                            "homepage": item.get("html_url") or f"https://github.com/{full_name}",
                            "stars": int(item.get("stargazers_count") or 0),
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
                            "summary": None,
                            "findings": [f.to_dict() for f in scan.findings[:200]],
                            "tasks": [],
                            "scores": [],
                        }
                    )
                    print(f"SCAN {full_name}@{sha[:8]} -> {scan.safety_grade} {scan.safety_score}/100 ({len(scan.findings)} findings)")
            except (UnsafeArchiveError, ValueError, httpx.HTTPError) as exc:
                print(f"SKIP {full_name}: {exc}", file=sys.stderr)
    finally:
        gh.close()
    return payloads


def push_payloads(api_url: str, worker_token: str, payloads: list[dict[str, Any]]) -> int:
    url = f"{api_url.rstrip('/')}/v1/worker/ingest"
    headers = {"Authorization": f"Bearer {worker_token}", "Content-Type": "application/json"}
    pushed = 0
    with httpx.Client(timeout=30.0) as client:
        for payload in payloads:
            resp = client.post(url, headers=headers, json=payload)
            if resp.status_code not in (200, 201):
                print(f"FAIL {payload['name']}: {resp.status_code} {resp.text[:300]}", file=sys.stderr)
                return 1
            print(f"OK   {payload['name']} ({payload['safety_grade']} {payload['safety_score']}/100)")
            pushed += 1
    print(f"Synced {pushed} scanned version(s) to {api_url}.")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Push real SkillHub scan results to Cloudflare D1 Worker")
    parser.add_argument("--api-url", default=os.getenv("SKILLHUB_API_URL", ""))
    parser.add_argument("--seed-golden", action="store_true", help="Scan golden/ and ingest into Worker D1")
    parser.add_argument("--crawl-github", action="store_true", help="Crawl, safely scan, and ingest public GitHub repos")
    parser.add_argument("--query", default="topic:mcp-server", help="GitHub search query")
    parser.add_argument("--kind", choices=["skill", "mcp_server"], default="mcp_server")
    parser.add_argument("--limit", type=int, default=5, help="Max repositories to crawl")
    args = parser.parse_args(argv)

    token = os.getenv("WORKER_API_TOKEN", "").strip()
    if not args.api_url or not token:
        parser.error("Provide --api-url (or SKILLHUB_API_URL) and set WORKER_API_TOKEN in environment.")
    if not args.seed_golden and not args.crawl_github:
        parser.error("Specify --seed-golden and/or --crawl-github.")

    payloads: list[dict[str, Any]] = []
    if args.seed_golden:
        payloads.extend(build_golden_payloads())
    if args.crawl_github:
        payloads.extend(
            crawl_and_scan_github(
                query=args.query,
                kind=args.kind,
                limit=args.limit,
                token=os.getenv("GITHUB_TOKEN", "").strip(),
                contact_email=os.getenv("CRAWLER_CONTACT_EMAIL", "maintainer@skillhub.example").strip(),
            )
        )
    if not payloads:
        print("No repositories scanned.")
        return 0
    return push_payloads(args.api_url, token, payloads)


if __name__ == "__main__":
    raise SystemExit(main())
