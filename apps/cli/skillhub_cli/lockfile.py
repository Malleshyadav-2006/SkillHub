"""Local `.skillhub/lock.json` tracking pinned SHAs and verified tree hashes."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

LOCKFILE_PATH = Path(".skillhub/lock.json")


def load_lockfile(path: Path = LOCKFILE_PATH) -> dict[str, Any]:
    if not path.is_file():
        return {"version": 1, "skills": {}}
    return json.loads(path.read_text(encoding="utf-8"))


def save_lockfile(data: dict[str, Any], path: Path = LOCKFILE_PATH) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


def record_install(
    *,
    skill_id: str,
    name: str,
    source: str,
    source_id: str,
    pinned_sha: str,
    tree_hash: str | None,
    safety_grade: str | None,
    safety_score: int | None,
    install_dir: str,
    lock_path: Path = LOCKFILE_PATH,
) -> None:
    lock = load_lockfile(lock_path)
    lock.setdefault("skills", {})[name] = {
        "skill_id": skill_id,
        "name": name,
        "source": source,
        "source_id": source_id,
        "pinned_sha": pinned_sha,
        "tree_hash": tree_hash,
        "safety_grade": safety_grade,
        "safety_score": safety_score,
        "install_dir": install_dir,
        "installed_at": datetime.now(timezone.utc).isoformat(),
    }
    save_lockfile(lock, lock_path)
