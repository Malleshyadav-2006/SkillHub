"""CLI entrypoint for crawler discovery and daily SHA drift monitoring.

Usage:
  python -m services.crawler.crawl --source github --query "filename:SKILL.md" --limit 50
  python -m services.crawler.crawl --monitor-drift
"""

from __future__ import annotations

import argparse

from services.common.config import get_settings
from services.common.db import get_repository
from services.common.queue import make_dedupe_key
from services.crawler.discovery import (
    discover_github_repos,
    discover_mcp_registry,
    discover_npm_packages,
)
from services.crawler.github_client import GitHubClient


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="SkillHub discovery & drift monitor CLI")
    parser.add_argument("--source", choices=["github", "mcp-registry", "npm"], default="github")
    parser.add_argument("--query", default="topic:mcp-server")
    parser.add_argument("--kind", choices=["skill", "mcp_server"], default="mcp_server")
    parser.add_argument("--limit", type=int, default=25)
    parser.add_argument("--monitor-drift", action="store_true", help="Enqueue SHA-change monitor jobs for active GitHub skills")
    args = parser.parse_args(argv)

    cfg = get_settings()
    repo = get_repository(cfg)

    if args.monitor_drift:
        data = repo.search_skills(limit=500)
        count = 0
        for item in data["items"]:
            if item["source"] == "github":
                if repo.enqueue_job(
                    job_type="monitor",
                    payload={"source_id": item["source_id"]},
                    dedupe_key=make_dedupe_key("monitor", item["source_id"], item.get("install", {}).get("pinned_sha") or "none"),
                    priority=80,
                ):
                    count += 1
        print(f"Enqueued {count} SHA-drift monitor job(s).")
        return 0

    gh = GitHubClient(
        token=cfg.github_token,
        app_id=cfg.github_app_id,
        app_private_key=cfg.github_app_private_key,
        installation_id=cfg.github_app_installation_id,
        contact_email=cfg.crawler_contact_email,
    )
    try:
        if args.source == "github":
            count = discover_github_repos(repo, gh, query=args.query, kind=args.kind, limit=args.limit)
        elif args.source == "mcp-registry":
            count = discover_mcp_registry(repo, limit=args.limit)
        else:
            count = discover_npm_packages(repo, size=args.limit)
        print(f"Discovery ({args.source}) enqueued {count} job(s).")
        return 0
    finally:
        gh.close()


if __name__ == "__main__":
    raise SystemExit(main())
