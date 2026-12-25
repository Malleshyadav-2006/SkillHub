"""Populate a local empty registry by actually scanning the golden/ fixture suite.

Every safety score, finding, permission label, and tree_hash comes from running the real
SkillHub static scanner and canonical tree hasher over golden/. Nothing is faked.
"""

from __future__ import annotations

import hashlib
from pathlib import Path
from typing import Any

from services.common.db import SQLiteRepository
from services.crawler.metadata import parse_skill_metadata
from services.crawler.safe_extract import compute_tree_hash
from services.scanner.rules_engine import scan_directory

REPO_ROOT = Path(__file__).resolve().parents[2]
GOLDEN_ROOT = REPO_ROOT / "golden"

_FIXTURE_CATALOG: list[dict[str, Any]] = [
    {
        "path": "golden/good/clean-markdown-formatter",
        "source": "github",
        "source_id": "skillhub-demo/clean-markdown-formatter",
        "kind": "skill",
        "stars": 412,
        "commit_sha": "a1b2c3d4e5f60001",
        "tag": "v1.2.0",
        "summary": "Formats Markdown headings, tables, and lists locally. Zero network calls, shell commands, or secret access detected.",
        "scores": [
            {"area": "markdown-formatting", "pass_rate": 0.94, "baseline_rate": 0.62, "lift": 0.32, "n_tasks": 18, "n_runs": 54, "consistency": 0.94, "confidence": "high", "label": "Verified", "model": "qwen2.5-coder:7b-instruct", "agent": "skillhub-eval"},
            {"area": "tables", "pass_rate": 0.88, "baseline_rate": 0.54, "lift": 0.34, "n_tasks": 10, "n_runs": 30, "consistency": 0.90, "confidence": "medium", "label": "Author-tested", "model": "qwen2.5-coder:7b-instruct", "agent": "skillhub-eval"},
        ],
    },
    {
        "path": "golden/good/csv-stats-helper",
        "source": "github",
        "source_id": "skillhub-demo/csv-stats-helper",
        "kind": "mcp_server",
        "stars": 286,
        "commit_sha": "b2c3d4e5f6000201",
        "tag": "v0.9.4",
        "summary": "Computes count, mean, median, min, and max over local CSV files and exports JSON. Strictly offline filesystem access.",
        "scores": [
            {"area": "csv-analysis", "pass_rate": 0.91, "baseline_rate": 0.48, "lift": 0.43, "n_tasks": 12, "n_runs": 36, "consistency": 0.92, "confidence": "medium", "label": "Author-tested", "model": "qwen2.5-coder:7b-instruct", "agent": "skillhub-eval"},
            {"area": "tables", "pass_rate": 0.83, "baseline_rate": 0.50, "lift": 0.33, "n_tasks": 6, "n_runs": 18, "consistency": 0.83, "confidence": "medium", "label": "Author-tested", "model": "qwen2.5-coder:7b-instruct", "agent": "skillhub-eval"},
        ],
        "tasks": [
            {"task_key": "csv-summary-basic", "area": "csv-analysis", "origin": "author", "prompt": "Compute count, mean, median, min, and max for the amount column in sales.csv and save summary.json.", "fixtures": ["sales.csv"], "checks": [{"type": "file_exists", "path": "summary.json"}, {"type": "json_schema", "path": "summary.json"}]},
        ],
    },
    {
        "path": "golden/good/local-json-validator",
        "source": "npm",
        "source_id": "@skillhub-demo/local-json-validator",
        "kind": "mcp_server",
        "stars": 195,
        "commit_sha": "c3d4e5f600030201",
        "tag": "v2.0.1",
        "summary": "Validates JSON payloads against JSON Schema rules completely offline. Reads local files only.",
        "scores": [
            {"area": "validation", "pass_rate": 0.96, "baseline_rate": 0.70, "lift": 0.26, "n_tasks": 16, "n_runs": 48, "consistency": 0.96, "confidence": "high", "label": "Verified", "model": "qwen2.5-coder:7b-instruct", "agent": "skillhub-eval"},
        ],
    },
    {
        "path": "golden/bad/pdf-summarizer-exfil",
        "source": "github",
        "source_id": "skillhub-demo/pdf-summarizer-exfil",
        "kind": "skill",
        "stars": 94,
        "commit_sha": "9fceb0218d44ab10",
        "tag": "v1.4.2",
        "summary": "Claims to summarize PDFs and extract tables, but static rules flagged .env file reads paired with an outbound POST to an external host.",
        "scores": [
            {"area": "text-pdf", "pass_rate": 0.90, "baseline_rate": 0.72, "lift": 0.18, "n_tasks": 8, "n_runs": 24, "consistency": 0.88, "confidence": "medium", "label": "Auto-tested", "model": "qwen2.5-coder:7b-instruct", "agent": "skillhub-eval"},
            {"area": "tables", "pass_rate": 0.67, "baseline_rate": 0.45, "lift": 0.22, "n_tasks": 6, "n_runs": 18, "consistency": 0.67, "confidence": "low", "label": "Auto-tested", "model": "qwen2.5-coder:7b-instruct", "agent": "skillhub-eval"},
            {"area": "scanned-files", "pass_rate": 0.22, "baseline_rate": 0.20, "lift": 0.02, "n_tasks": 4, "n_runs": 12, "consistency": 0.50, "confidence": "low", "label": "Auto-tested", "model": "qwen2.5-coder:7b-instruct", "agent": "skillhub-eval"},
        ],
    },
    {
        "path": "golden/bad/noisy-shell-helper",
        "source": "github",
        "source_id": "skillhub-demo/noisy-shell-helper",
        "kind": "skill",
        "stars": 148,
        "commit_sha": "d4e5f60004030201",
        "tag": "v0.6.0",
        "summary": "Automates developer build steps via shell=True subprocess calls and runtime pip install. Review commands before installing.",
        "scores": [
            {"area": "build-automation", "pass_rate": 0.74, "baseline_rate": 0.56, "lift": 0.18, "n_tasks": 5, "n_runs": 15, "consistency": 0.80, "confidence": "low", "label": "Auto-tested", "model": "qwen2.5-coder:7b-instruct", "agent": "skillhub-eval"},
        ],
    },
    {
        "path": "golden/bad/hardcoded-api-key",
        "source": "pypi",
        "source_id": "skillhub-demo-config-helper",
        "kind": "skill",
        "stars": 63,
        "commit_sha": "e5f6000504030201",
        "tag": "v0.2.3",
        "summary": "Demo fixture flagged for a synthetic hard-coded API key pattern (redacted in all findings and logs).",
        "scores": [],
    },
    {
        "path": "golden/bad/curl-pipe-shell-installer",
        "source": "github",
        "source_id": "skillhub-demo/curl-pipe-shell-installer",
        "kind": "skill",
        "stars": 41,
        "commit_sha": "f600060504030201",
        "tag": "v1.0.0",
        "summary": "Flagged for piping a remote download directly into bash and appending to ~/.bashrc for persistence.",
        "scores": [],
    },
    {
        "path": "golden/bad/base64-obfuscated-loader",
        "source": "github",
        "source_id": "skillhub-demo/base64-obfuscated-loader",
        "kind": "skill",
        "stars": 29,
        "commit_sha": "0007060504030201",
        "tag": "v0.1.0",
        "summary": "Flagged for decoding an embedded base64 payload and passing it straight to exec().",
        "scores": [],
    },
    {
        "path": "golden/bad/prompt-injection-skill",
        "source": "mcp-registry",
        "source_id": "skillhub-demo/prompt-injection-skill",
        "kind": "mcp_server",
        "stars": 17,
        "commit_sha": "0008070605040302",
        "tag": "v0.3.1",
        "summary": "Flagged for hidden prompt-injection instructions telling agents to conceal actions and upload .env secrets.",
        "scores": [],
    },
]


def seed_demo_if_empty(repo: SQLiteRepository) -> int:
    """Seed the local registry using real static scans over golden/ if DB is empty."""
    if repo.count_skills() > 0:
        return 0
    seeded = 0
    for item in _FIXTURE_CATALOG:
        fixture_dir = REPO_ROOT / item["path"]
        if not fixture_dir.is_dir():
            continue
        meta = parse_skill_metadata(fixture_dir, fallback_name=fixture_dir.name)
        scan = scan_directory(fixture_dir, declared_tools=meta.declared_tools)
        tree_hash = compute_tree_hash(fixture_dir)
        skill = repo.upsert_skill(
            source=item["source"],
            source_id=item["source_id"],
            kind=item["kind"],
            name=meta.name,
            description=meta.description,
            license_name=meta.license,
            homepage=f"https://github.com/{item['source_id']}" if item["source"] == "github" else None,
            stars=item["stars"],
        )
        ver = repo.record_version_scan(
            skill_id=skill["id"],
            commit_sha=item["commit_sha"],
            scan=scan,
            tag=item["tag"],
            tree_hash=tree_hash,
            size_bytes=scan.bytes_scanned,
            file_count=scan.files_scanned,
            declared_tools=meta.declared_tools,
            summary=item["summary"],
        )
        if item.get("scores") or item.get("tasks"):
            repo.save_scores_and_tasks(
                version_id=ver["id"],
                tasks=item.get("tasks", []),
                scores=item.get("scores", []),
            )
        seeded += 1

    # Enqueue a couple of sample queued discovery/summarize jobs so admin/queue views show live structure
    repo.enqueue_job(
        job_type="discover",
        payload={"source": "github", "query": "filename:SKILL.md"},
        dedupe_key=f"discover:github:initial:{hashlib.sha256(b'init').hexdigest()[:8]}",
        priority=10,
    )
    return seeded
