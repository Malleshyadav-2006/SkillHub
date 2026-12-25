"""Queue worker executing discover, fetch, scan, monitor, and summarize jobs."""

from __future__ import annotations

import logging
import socket
import tempfile
import uuid
from pathlib import Path
from typing import Any

from services.common.config import Settings, get_settings
from services.common.db import SQLiteRepository, get_repository
from services.common.logging import get_logger, log_event
from services.common.queue import make_dedupe_key
from services.common.storage import ObjectStore, get_object_store
from services.crawler.discovery import (
    discover_github_repos,
    discover_mcp_registry,
    discover_npm_packages,
)
from services.crawler.github_client import GitHubClient
from services.crawler.metadata import parse_skill_metadata
from services.crawler.safe_extract import safe_extract_tar
from services.evaluator.llm import summarize_skill_text
from services.scanner.docker_runner import scan_with_sandbox

logger = get_logger("skillhub.worker")


def process_fetch_and_scan(
    repo: SQLiteRepository,
    store: ObjectStore,
    gh: GitHubClient,
    cfg: Settings,
    payload: dict[str, Any],
) -> dict[str, Any]:
    source = payload.get("source", "github")
    source_id = payload["source_id"]
    kind = payload.get("kind", "skill")
    if source != "github":
        return {"skipped": True, "reason": f"Unsupported archive source {source}"}

    commit_sha = payload.get("commit_sha")
    tag = payload.get("tag")
    if not commit_sha:
        commit_sha, tag = gh.resolve_head_sha(source_id)

    skill = repo.upsert_skill(
        source="github",
        source_id=source_id,
        kind=kind,
        name=source_id.split("/")[-1],
        homepage=f"https://github.com/{source_id}",
    )
    if repo.has_current_version(skill["id"], commit_sha, cfg.scanner_version, cfg.ruleset_version):
        return {"skipped": True, "reason": "already_scanned", "sha": commit_sha}

    tar_bytes = gh.download_tarball(source_id, commit_sha)
    snapshot_key = f"snapshots/github/{source_id}/{commit_sha}.tar.gz"
    store.put_bytes(snapshot_key, tar_bytes, content_type="application/gzip")

    with tempfile.TemporaryDirectory(prefix="skillhub-scan-") as tmp:
        extracted = safe_extract_tar(tar_bytes, tmp, strip_top_dir=True)
        meta = parse_skill_metadata(tmp, fallback_name=source_id.split("/")[-1])
        scan = scan_with_sandbox(
            tmp,
            use_docker=cfg.scanner_use_docker,
            docker_image=cfg.scanner_docker_image,
            declared_tools=meta.declared_tools,
        )
        skill = repo.upsert_skill(
            source="github",
            source_id=source_id,
            kind=meta.kind if meta.kind else kind,
            name=meta.name,
            description=meta.description,
            license_name=meta.license,
            homepage=f"https://github.com/{source_id}",
            stars=int(skill.get("stars") or 0),
        )
        ver = repo.record_version_scan(
            skill_id=skill["id"],
            commit_sha=commit_sha,
            scan=scan,
            tag=tag,
            tree_hash=extracted.tree_hash,
            snapshot_key=snapshot_key,
            size_bytes=extracted.total_bytes,
            file_count=extracted.file_count,
            declared_tools=meta.declared_tools,
        )
        # Queue AI summarize job separately (processed by Kaggle/Colab or API LLM worker)
        repo.enqueue_job(
            job_type="summarize",
            payload={
                "skill_id": skill["id"],
                "version_id": ver["id"],
                "source_id": source_id,
                "commit_sha": commit_sha,
                "name": meta.name,
                "description": meta.description or "",
                "readme_excerpt": (Path(tmp) / "SKILL.md").read_text(encoding="utf-8", errors="ignore")[:3000]
                if (Path(tmp) / "SKILL.md").is_file()
                else "",
            },
            dedupe_key=make_dedupe_key("summarize", source_id, commit_sha),
            priority=200,
        )
        return {
            "skill_id": skill["id"],
            "version_id": ver["id"],
            "sha": commit_sha,
            "grade": scan.safety_grade,
            "score": scan.safety_score,
            "findings": len(scan.findings),
        }


def run_one_job(
    repo: SQLiteRepository,
    store: ObjectStore,
    gh: GitHubClient,
    cfg: Settings,
    worker_id: str,
    job_types: list[str] | None = None,
) -> bool:
    reaped = repo.reap_expired_leases()
    if reaped:
        log_event(logger, logging.INFO, "reaped_expired_leases", count=reaped)

    job = repo.claim_job(worker_id, job_types=job_types)
    if not job:
        return False

    job_id = int(job["id"])
    jtype = job["type"]
    payload = job["payload"]
    log_event(logger, logging.INFO, "job_started", job_id=job_id, type=jtype, worker_id=worker_id)

    try:
        if jtype == "discover":
            src = payload.get("source", "github")
            if src == "github":
                discover_github_repos(repo, gh, query=payload.get("query", "filename:SKILL.md"), kind=payload.get("kind", "skill"))
            elif src == "mcp-registry":
                discover_mcp_registry(repo)
            elif src == "npm":
                discover_npm_packages(repo)
        elif jtype in ("fetch", "scan"):
            process_fetch_and_scan(repo, store, gh, cfg, payload)
        elif jtype == "monitor":
            source_id = payload["source_id"]
            sha, tag = gh.resolve_head_sha(source_id)
            skill = repo.get_skill_detail(source_id)
            latest_sha = ((skill or {}).get("version") or {}).get("commit_sha")
            if latest_sha != sha:
                repo.enqueue_job(
                    job_type="fetch",
                    payload={"source": "github", "source_id": source_id, "commit_sha": sha, "tag": tag},
                    dedupe_key=make_dedupe_key("fetch", "github", source_id, sha),
                    priority=50,
                )
        elif jtype == "summarize":
            if cfg.llm_base_url:
                summary = summarize_skill_text(
                    name=payload.get("name", ""),
                    description=payload.get("description", ""),
                    skill_text=payload.get("readme_excerpt", ""),
                    base_url=cfg.llm_base_url,
                    model=cfg.llm_model,
                    api_key=cfg.llm_api_key,
                )
                repo.update_version_summary(payload["version_id"], summary)
        else:
            log_event(logger, logging.INFO, "job_deferred_to_gpu_worker", job_id=job_id, type=jtype)
        repo.complete_job(job_id, worker_id)
        log_event(logger, logging.INFO, "job_done", job_id=job_id, type=jtype)
    except Exception as exc:
        new_state = repo.fail_job(job_id, worker_id, str(exc))
        log_event(logger, logging.ERROR, "job_failed", job_id=job_id, type=jtype, next_state=new_state, error=str(exc))
    return True


def main() -> int:
    cfg = get_settings()
    repo = get_repository(cfg)
    store = get_object_store(cfg)
    gh = GitHubClient(
        token=cfg.github_token,
        app_id=cfg.github_app_id,
        app_private_key=cfg.github_app_private_key,
        installation_id=cfg.github_app_installation_id,
        contact_email=cfg.crawler_contact_email,
    )
    worker_id = f"{socket.gethostname()}-{uuid.uuid4().hex[:8]}"
    try:
        processed = 0
        while run_one_job(repo, store, gh, cfg, worker_id, job_types=["discover", "fetch", "scan", "monitor", "summarize"]):
            processed += 1
        print(f"Worker {worker_id} finished {processed} job(s).")
        return 0
    finally:
        gh.close()


if __name__ == "__main__":
    raise SystemExit(main())
