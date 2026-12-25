"""Hardened Docker runner for Semgrep + gitleaks + native scanner (spec section 9).

Executes with:
  --network none
  --read-only
  --cap-drop ALL
  --security-opt no-new-privileges
  --pids-limit 128
  --memory 1g
  --cpus 1
  --user 10001:10001

Falls back to the pure-Python rules_engine when Docker is disabled or unavailable.
"""

from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

from services.scanner.models import Finding, ScanResult
from services.scanner.rules_engine import scan_directory


def docker_available() -> bool:
    return shutil.which("docker") is not None


def scan_with_sandbox(
    target_dir: str | Path,
    *,
    use_docker: bool = False,
    docker_image: str = "skillhub-scanner:1.0.0",
    timeout_seconds: int = 120,
    declared_tools: list[str] | None = None,
) -> ScanResult:
    """Run static scan inside a no-network read-only container if enabled, else native engine."""
    target = Path(target_dir).resolve()
    if not use_docker or not docker_available():
        return scan_directory(target, declared_tools=declared_tools)

    cmd = [
        "docker",
        "run",
        "--rm",
        "--network", "none",
        "--read-only",
        "--tmpfs", "/tmp:rw,noexec,nosuid,size=128m",
        "--cap-drop", "ALL",
        "--security-opt", "no-new-privileges",
        "--pids-limit", "128",
        "--memory", "1g",
        "--cpus", "1",
        "--user", "10001:10001",
        "-v", f"{target}:/scan:ro",
        docker_image,
        "/scan",
    ]
    completed = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        timeout=timeout_seconds,
        check=False,
    )
    if completed.returncode != 0:
        raise RuntimeError(f"Containerized scanner failed ({completed.returncode}): {completed.stderr[:400]}")

    payload = json.loads(completed.stdout)
    findings = [
        Finding(
            rule_id=f["rule_id"],
            category=f.get("category", "general"),
            severity=f["severity"],
            file_path=f.get("file_path", ""),
            line=int(f.get("line", 0)),
            snippet_redacted=f.get("snippet_redacted", ""),
            message=f.get("message", ""),
        )
        for f in payload.get("findings", [])
    ]
    return ScanResult(
        scanner_version=payload["scanner_version"],
        ruleset_version=payload["ruleset_version"],
        safety_score=int(payload["safety_score"]),
        safety_grade=payload["safety_grade"],
        permissions=payload["permissions"],
        findings=findings,
        files_scanned=int(payload.get("files_scanned", 0)),
        bytes_scanned=int(payload.get("bytes_scanned", 0)),
        declared_vs_detected_mismatch=payload.get("declared_vs_detected_mismatch", []),
        engine="docker",
    )
