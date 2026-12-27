"""Isolated Docker sandbox worker for SkillHub `run_tests` jobs.

Claims queued `run_tests` jobs via POST /v1/worker/claim, safely fetches the pinned
commit tarball, executes deterministic checks inside a locked-down Docker container
(--network=none, --read-only, non-root UID 65534, zero secrets injected), and
reports scores via POST /v1/worker/jobs/:id/complete.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

import httpx

from services.crawler.github_client import GitHubClient
from services.crawler.safe_extract import safe_extract_tar
from services.evaluator.checks import evaluate_all_checks
from services.evaluator.scoring import aggregate_area_scores
from services.evaluator.spec_parser import load_tests_file

SANDBOX_IMAGE = "skillhub-eval-sandbox:latest"
_SAFE_SLUG_RE = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")
_SAFE_SHA_RE = re.compile(r"^[a-fA-F0-9]{7,40}$")


def _run_in_docker(repo_dir: Path, command: list[str], timeout_sec: int = 30) -> tuple[int, str]:
    """Execute one verification command inside an air-gapped, non-root Docker container."""
    docker_cmd = [
        "docker", "run", "--rm",
        "--network=none",
        "--read-only",
        "--tmpfs", "/work:rw,size=64m",
        "--memory=256m",
        "--cpus=0.5",
        "--pids-limit=64",
        "--user", "65534:65534",
        "--cap-drop=ALL",
        "--security-opt", "no-new-privileges",
        "-v", f"{repo_dir.resolve()}:/repo:ro",
        "-w", "/work",
        SANDBOX_IMAGE,
        *command,
    ]
    proc = subprocess.run(docker_cmd, capture_output=True, text=True, timeout=timeout_sec, check=False)
    output = (proc.stdout or "") + (proc.stderr or "")
    return proc.returncode, output[:4000]


def evaluate_repo_in_sandbox(repo_dir: Path, *, use_docker: bool = True) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Run author tests (skillhub-tests.yaml) or safe static structure smoke checks."""
    author_file = repo_dir / "skillhub-tests.yaml"
    tasks_out: list[dict[str, Any]] = []
    run_records: list[dict[str, Any]] = []

    if author_file.is_file():
        for spec in load_tests_file(author_file):
            # Never execute untrusted author-supplied commands outside the Docker sandbox!
            safe_checks = [c for c in spec.checks if c.get("type") != "command_exit_code"]
            cmd_checks = [c for c in spec.checks if c.get("type") == "command_exit_code" and isinstance(c.get("command"), list)]
            passed = True
            if safe_checks:
                ok_static, _, _ = evaluate_all_checks(repo_dir, safe_checks)
                passed = passed and ok_static
            if cmd_checks:
                if not use_docker:
                    passed = False
                else:
                    for cc in cmd_checks:
                        argv = [str(a) for a in cc["command"]]
                        rc, _ = _run_in_docker(repo_dir, argv)
                        if rc != int(cc.get("equals", 0)):
                            passed = False
            tasks_out.append(
                {
                    "task_key": spec.task_key,
                    "area": spec.area,
                    "origin": spec.origin,
                    "prompt": spec.prompt,
                    "fixtures": spec.fixtures,
                    "checks": spec.checks,
                }
            )
            run_records.append(
                {
                    "area": spec.area,
                    "task_key": spec.task_key,
                    "origin": spec.origin,
                    "variant": "with_skill",
                    "passed": passed,
                }
            )
            run_records.append(
                {
                    "area": spec.area,
                    "task_key": spec.task_key,
                    "origin": spec.origin,
                    "variant": "baseline",
                    "passed": False,
                }
            )
    else:
        # Deterministic sandbox check: verify Python syntax & manifest integrity inside container
        py_check_code = (
            "import json, pathlib, py_compile, sys\n"
            "root = pathlib.Path('/repo')\n"
            "has_doc = (root/'SKILL.md').is_file() or (root/'README.md').is_file()\n"
            "bad_py = 0\n"
            "py_files = list(root.rglob('*.py'))[:40]\n"
            "for p in py_files:\n"
            "    try: py_compile.compile(str(p), doraise=True)\n"
            "    except Exception: bad_py += 1\n"
            "print(json.dumps({'has_doc': has_doc, 'py_files': len(py_files), 'bad_py': bad_py}))\n"
            "sys.exit(0 if (has_doc and bad_py == 0) else 1)\n"
        )
        if use_docker:
            rc, out = _run_in_docker(repo_dir, ["python", "-c", py_check_code])
        else:
            has_doc = (repo_dir / "SKILL.md").is_file() or (repo_dir / "README.md").is_file()
            rc, out = (0 if has_doc else 1), json.dumps({"has_doc": has_doc})

        task_key = "sandbox-integrity-v1"
        tasks_out.append(
            {
                "task_key": task_key,
                "area": "sandbox-integrity",
                "origin": "generated",
                "prompt": "Verify documentation presence and Python syntax integrity in an air-gapped container.",
                "fixtures": [],
                "checks": [{"type": "command_exit_code", "equals": 0}],
            }
        )
        run_records.append(
            {
                "area": "sandbox-integrity",
                "task_key": task_key,
                "origin": "generated",
                "variant": "with_skill",
                "passed": rc == 0,
                "detail": out[:200],
            }
        )
        run_records.append(
            {
                "area": "sandbox-integrity",
                "task_key": task_key,
                "origin": "generated",
                "variant": "baseline",
                "passed": False,
            }
        )

    area_scores, _ = aggregate_area_scores(run_records, model="docker-sandbox-v1", agent="skillhub-sandbox")
    return tasks_out, [s.to_dict() for s in area_scores]


def process_queued_jobs(api_url: str, worker_token: str, github_token: str, max_jobs: int, use_docker: bool) -> int:
    headers = {"Authorization": f"Bearer {worker_token}", "Content-Type": "application/json"}
    worker_id = f"gh-sandbox-{os.getenv('GITHUB_RUN_ID', 'local')}"
    processed = 0

    gh = GitHubClient(token=github_token, max_retries=2)
    try:
      with httpx.Client(timeout=30.0) as client:
        for _ in range(max_jobs):
            resp = client.post(
                f"{api_url.rstrip('/')}/v1/worker/claim",
                headers=headers,
                json={"worker_id": worker_id, "job_types": ["run_tests"], "lease_seconds": 600},
            )
            if resp.status_code != 200:
                print(f"Claim failed: HTTP {resp.status_code} {resp.text[:200]}", file=sys.stderr)
                break
            job = resp.json().get("job")
            if not job:
                print("No queued run_tests jobs.")
                break

            job_id = job["id"]
            payload = job.get("payload") or {}
            source_id = str(payload.get("source_id") or "")
            commit_sha = str(payload.get("commit_sha") or "")
            try:
                if payload.get("source") != "github" or not _SAFE_SLUG_RE.match(source_id) or not _SAFE_SHA_RE.match(commit_sha):
                    raise ValueError(f"Unsupported or invalid sandbox target: {payload.get('source')} {source_id!r}")
                tar_bytes = gh.download_tarball(source_id, commit_sha, max_bytes=25 * 1024 * 1024)
                with tempfile.TemporaryDirectory(prefix="skillhub-sb-") as tmp:
                    safe_extract_tar(tar_bytes, tmp, max_archive_bytes=25 * 1024 * 1024, strip_top_dir=True)
                    tasks, scores = evaluate_repo_in_sandbox(Path(tmp), use_docker=use_docker)
                client.post(
                    f"{api_url.rstrip('/')}/v1/worker/jobs/{job_id}/complete",
                    headers=headers,
                    json={"worker_id": worker_id, "tasks": tasks, "scores": scores},
                )
                print(f"SANDBOX DONE job={job_id} repo={source_id}@{commit_sha[:8]} scores={len(scores)}")
                processed += 1
            except Exception as exc:
                client.post(
                    f"{api_url.rstrip('/')}/v1/worker/jobs/{job_id}/fail",
                    headers=headers,
                    json={"worker_id": worker_id, "error": str(exc)[:900]},
                )
                print(f"SANDBOX FAIL job={job_id} repo={source_id}: {exc}", file=sys.stderr)
    finally:
        gh.close()

    print(f"Sandbox worker finished: processed={processed}")
    return 0


def run_auto_ai_batch(api_url: str, worker_token: str, count: int) -> int:
    """Trigger quota-safe Workers AI A/B evals 1-by-1 until count reached, caught up, or daily cap hit."""
    url = f"{api_url.rstrip('/')}/v1/worker/auto-eval-next"
    headers = {"Authorization": f"Bearer {worker_token}", "Content-Type": "application/json"}
    ran = 0
    with httpx.Client(timeout=60.0) as client:
        for _ in range(count):
            try:
                resp = client.post(url, headers=headers)
            except httpx.HTTPError as exc:
                print(f"AUTO-AI WARN transient HTTP error: {exc}", file=sys.stderr)
                continue
            if resp.status_code == 429:
                print("AUTO-AI: daily quota reserve reached; stopping cleanly until 00:00 UTC.")
                break
            if resp.status_code != 200:
                print(f"AUTO-AI WARN HTTP {resp.status_code}: {resp.text[:200]}", file=sys.stderr)
                break
            data = resp.json()
            if data.get("done"):
                print(f"AUTO-AI: caught up ({data.get('reason')}).")
                break
            ran += 1
            print(f"AUTO-AI {ran}/{count}: {data.get('source_id')} [{data.get('area')}] winner={data.get('winner')} lift={data.get('lift_pts')}")
            time.sleep(1.5)
    print(f"Auto-AI batch finished: ran={ran}")
    return ran


def run_auto_triage_batch(api_url: str, worker_token: str, count: int) -> int:
    """Automatically triage top-star yellow/red repos for false positives (quota-safe)."""
    url = f"{api_url.rstrip('/')}/v1/worker/auto-triage-next"
    headers = {"Authorization": f"Bearer {worker_token}", "Content-Type": "application/json"}
    ran = 0
    with httpx.Client(timeout=45.0) as client:
        for _ in range(count):
            try:
                resp = client.post(url, headers=headers)
            except httpx.HTTPError as exc:
                print(f"AUTO-TRIAGE WARN transient HTTP error: {exc}", file=sys.stderr)
                continue
            if resp.status_code == 429:
                print("AUTO-TRIAGE: daily cap reached; stopping cleanly until 00:00 UTC.")
                break
            if resp.status_code != 200:
                print(f"AUTO-TRIAGE WARN HTTP {resp.status_code}: {resp.text[:200]}", file=sys.stderr)
                break
            data = resp.json()
            if data.get("done"):
                print(f"AUTO-TRIAGE: caught up ({data.get('reason')}).")
                break
            ran += 1
            print(f"AUTO-TRIAGE {ran}/{count}: {data.get('source_id')} -> {data.get('triage_label')} ({data.get('triage_model')})")
            time.sleep(1.0)
    print(f"Auto-triage batch finished: ran={ran}")
    return ran


def queue_auto_sandbox_batch(api_url: str, worker_token: str, limit: int) -> int:
    url = f"{api_url.rstrip('/')}/v1/worker/auto-queue-sandbox"
    headers = {"Authorization": f"Bearer {worker_token}", "Content-Type": "application/json"}
    try:
        with httpx.Client(timeout=30.0) as client:
            resp = client.post(url, headers=headers, json={"limit": limit})
            if resp.status_code == 200:
                data = resp.json()
                print(f"AUTO-QUEUE SANDBOX: candidates={data.get('candidates')} queued={data.get('queued')}")
                return int(data.get("queued", 0))
            print(f"AUTO-QUEUE WARN HTTP {resp.status_code}: {resp.text[:200]}", file=sys.stderr)
    except httpx.HTTPError as exc:
        print(f"AUTO-QUEUE WARN transient HTTP error: {exc}", file=sys.stderr)
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="SkillHub isolated Docker sandbox evaluator")
    parser.add_argument("--api-url", default=os.getenv("SKILLHUB_API_URL", ""))
    parser.add_argument("--auto-eval-count", type=int, default=0, help="Run up to N automatic Workers AI A/B evals")
    parser.add_argument("--auto-triage-count", type=int, default=0, help="Auto-triage up to N yellow/red repos for false positives")
    parser.add_argument("--auto-queue-count", type=int, default=0, help="Auto-enqueue up to N green/yellow repos for Docker sandbox")
    parser.add_argument("--max-jobs", type=int, default=20)
    parser.add_argument("--no-docker", action="store_true", help="Skip Docker isolation (for local dry tests only)")
    args = parser.parse_args(argv)

    token = os.getenv("WORKER_API_TOKEN", "").strip()
    if not args.api_url or not token:
        parser.error("Set SKILLHUB_API_URL and WORKER_API_TOKEN.")
    if args.auto_triage_count > 0:
        run_auto_triage_batch(args.api_url, token, args.auto_triage_count)
    if args.auto_eval_count > 0:
        run_auto_ai_batch(args.api_url, token, args.auto_eval_count)
    if args.auto_queue_count > 0:
        queue_auto_sandbox_batch(args.api_url, token, args.auto_queue_count)
    return process_queued_jobs(args.api_url, token, os.getenv("GITHUB_TOKEN", "").strip(), args.max_jobs, use_docker=not args.no_docker)


if __name__ == "__main__":
    raise SystemExit(main())
