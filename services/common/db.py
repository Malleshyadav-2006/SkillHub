"""Dual-backend repository for SkillHub.

Uses Supabase Postgres (psycopg3 + ConnectionPool) with FOR UPDATE SKIP LOCKED
when DATABASE_URL is configured. Automatically falls back to a local SQLite database
with the identical Repository interface for offline development, CI, and demos.
"""

from __future__ import annotations

import hashlib
import json
import sqlite3
import threading
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from services.common.alerts import send_alert
from services.common.config import Settings, get_settings
from services.common.queue import compute_backoff_seconds
from services.scanner.models import ScanResult

GRADE_RANK = {"green": 0, "yellow": 1, "red": 2}
CONFIDENCE_RANK = {"low": 0, "medium": 1, "high": 2}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _future_iso(seconds: int) -> str:
    return (datetime.now(timezone.utc) + timedelta(seconds=seconds)).isoformat()


def _new_id() -> str:
    return str(uuid.uuid4())


def hash_api_key(raw_key: str, pepper: str = "") -> str:
    return hashlib.sha256(f"{pepper}:{raw_key}".encode("utf-8")).hexdigest()


def _parse_json(value: Any, default: Any) -> Any:
    if value is None:
        return default
    if isinstance(value, (dict, list)):
        return value
    try:
        return json.loads(value)
    except (TypeError, json.JSONDecodeError):
        return default


_SQLITE_SCHEMA = """
create table if not exists skills (
  id text primary key,
  source text not null,
  source_id text not null,
  kind text not null,
  name text not null,
  description text,
  license text,
  homepage text,
  stars integer not null default 0,
  status text not null default 'active',
  status_reason text,
  latest_commit_sha text,
  first_seen_at text not null,
  updated_at text not null,
  unique (source, source_id)
);

create table if not exists versions (
  id text primary key,
  skill_id text not null references skills(id) on delete cascade,
  commit_sha text not null,
  tag text,
  tree_hash text,
  snapshot_key text,
  size_bytes integer not null default 0,
  file_count integer not null default 0,
  declared_tools text not null default '[]',
  scanner_version text,
  ruleset_version text,
  safety_score integer,
  safety_grade text,
  permissions text not null default '{}',
  summary text,
  grade_regression integer not null default 0,
  previous_grade text,
  scanned_at text,
  created_at text not null,
  unique (skill_id, commit_sha)
);

create table if not exists findings (
  id text primary key,
  version_id text not null references versions(id) on delete cascade,
  rule_id text not null,
  category text,
  severity text not null,
  file_path text,
  line integer,
  snippet_redacted text,
  message text not null,
  created_at text not null
);

create table if not exists finding_replies (
  id text primary key,
  finding_id text not null references findings(id) on delete cascade,
  author_handle text not null,
  body text not null,
  verified_owner integer not null default 0,
  created_at text not null
);

create table if not exists test_tasks (
  id text primary key,
  version_id text not null references versions(id) on delete cascade,
  task_key text not null,
  area text not null,
  origin text not null,
  prompt text not null,
  fixtures text not null default '[]',
  checks text not null default '[]',
  created_at text not null,
  unique (version_id, task_key)
);

create table if not exists test_runs (
  id text primary key,
  task_id text not null references test_tasks(id) on delete cascade,
  variant text not null,
  run_index integer not null,
  agent text,
  model text not null,
  passed integer not null,
  score real not null default 0,
  tokens_in integer not null default 0,
  tokens_out integer not null default 0,
  duration_ms integer not null default 0,
  transcript_key text,
  created_at text not null
);

create table if not exists scores (
  id text primary key,
  version_id text not null references versions(id) on delete cascade,
  area text not null,
  pass_rate real not null,
  baseline_rate real not null,
  lift real not null,
  n_tasks integer not null,
  n_runs integer not null,
  consistency real not null,
  confidence text not null,
  label text not null default 'Auto-tested',
  agent text,
  model text not null,
  evaluated_at text not null,
  unique (version_id, area, model)
);

create table if not exists jobs (
  id integer primary key autoincrement,
  type text not null,
  payload text not null default '{}',
  dedupe_key text unique,
  priority integer not null default 100,
  state text not null default 'queued',
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  run_after text not null,
  lease_until text,
  locked_by text,
  last_error text,
  created_at text not null,
  updated_at text not null
);

create table if not exists claims (
  id text primary key,
  skill_id text not null references skills(id) on delete cascade,
  github_username text not null,
  contact_email text,
  verification_method text not null,
  verification_token text not null,
  status text not null default 'pending',
  notes text,
  created_at text not null,
  verified_at text
);

create table if not exists takedowns (
  id text primary key,
  skill_id text references skills(id) on delete set null,
  source_id text not null,
  requester_name text not null,
  requester_email text not null,
  reason text not null,
  status text not null default 'open',
  audit_trail text not null default '[]',
  created_at text not null,
  resolved_at text
);

create table if not exists api_keys (
  id text primary key,
  key_hash text not null unique,
  key_prefix text not null,
  owner text not null,
  tier text not null default 'free',
  rate_limit_per_min integer not null default 60,
  revoked integer not null default 0,
  last_used_at text,
  created_at text not null
);

create table if not exists crawler_cursors (
  source text primary key,
  cursor text,
  etag text,
  metadata text not null default '{}',
  updated_at text not null
);
"""


def _format_version_summary(row: dict[str, Any], scores: list[dict[str, Any]]) -> dict[str, Any]:
    permissions = _parse_json(row.get("permissions"), {})
    perm_labels = [k for k, v in permissions.items() if v]
    total_tasks = sum(int(s["n_tasks"]) for s in scores)
    overall = (
        round(
            sum(float(s["pass_rate"]) * int(s["n_tasks"]) for s in scores) / total_tasks * 100,
            1,
        )
        if total_tasks > 0
        else None
    )
    overall_lift = (
        round(
            sum(float(s["lift"]) * int(s["n_tasks"]) for s in scores) / total_tasks * 100,
            1,
        )
        if total_tasks > 0
        else None
    )
    areas = {
        s["area"]: {
            "pass_rate": round(float(s["pass_rate"]), 3),
            "baseline_rate": round(float(s["baseline_rate"]), 3),
            "lift": round(float(s["lift"]), 3),
            "n_tasks": int(s["n_tasks"]),
            "n_runs": int(s["n_runs"]),
            "consistency": round(float(s["consistency"]), 3),
            "confidence": s["confidence"],
            "label": s.get("label", "Auto-tested"),
            "agent": s.get("agent") or "skillhub-eval",
            "model": s["model"],
        }
        for s in scores
    }
    lowest_conf = (
        min(scores, key=lambda s: CONFIDENCE_RANK.get(s["confidence"], 0))["confidence"]
        if scores
        else None
    )
    tested_with = (
        f"{scores[0]['model']}, {scores[0].get('agent') or 'skillhub-eval'}, {total_tasks} tasks x 3 runs"
        if scores
        else None
    )
    return {
        "id": row["id"],
        "commit_sha": row["commit_sha"],
        "tag": row.get("tag"),
        "tree_hash": row.get("tree_hash"),
        "size_bytes": int(row.get("size_bytes") or 0),
        "file_count": int(row.get("file_count") or 0),
        "declared_tools": _parse_json(row.get("declared_tools"), []),
        "scanner_version": row.get("scanner_version"),
        "ruleset_version": row.get("ruleset_version"),
        "safety_score": int(row["safety_score"]) if row.get("safety_score") is not None else None,
        "safety_grade": row.get("safety_grade"),
        "grade_regression": bool(row.get("grade_regression")),
        "previous_grade": row.get("previous_grade"),
        "permissions": permissions,
        "permission_labels": perm_labels,
        "summary": row.get("summary"),
        "scanned_at": str(row["scanned_at"]) if row.get("scanned_at") else None,
        "performance": {
            "overall": overall,
            "overall_lift": overall_lift,
            "confidence": lowest_conf,
            "tested_with": tested_with,
            "areas": areas,
        },
    }


class SQLiteRepository:
    """Thread-safe local SQLite repository mirroring the Supabase Postgres schema."""

    backend_name = "sqlite"

    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._conn = sqlite3.connect(str(db_path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        with self._lock:
            self._conn.execute("PRAGMA foreign_keys = ON;")
            self._conn.execute("PRAGMA journal_mode = WAL;")
            self._conn.executescript(_SQLITE_SCHEMA)
            self._conn.commit()

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    def count_skills(self) -> int:
        with self._lock:
            row = self._conn.execute("select count(*) as c from skills").fetchone()
            return int(row["c"]) if row else 0

    def upsert_skill(
        self,
        *,
        source: str,
        source_id: str,
        kind: str,
        name: str,
        description: str | None = None,
        license_name: str | None = None,
        homepage: str | None = None,
        stars: int = 0,
    ) -> dict[str, Any]:
        now = _now_iso()
        with self._lock:
            existing = self._conn.execute(
                "select * from skills where source = ? and source_id = ?",
                (source, source_id),
            ).fetchone()
            if existing:
                self._conn.execute(
                    """update skills set name=?, description=coalesce(?, description),
                       license=coalesce(?, license), homepage=coalesce(?, homepage),
                       stars=?, updated_at=? where id=?""",
                    (name, description, license_name, homepage, stars, now, existing["id"]),
                )
                self._conn.commit()
                row = self._conn.execute("select * from skills where id=?", (existing["id"],)).fetchone()
                return dict(row)

            skill_id = _new_id()
            self._conn.execute(
                """insert into skills (id, source, source_id, kind, name, description, license, homepage, stars, status, first_seen_at, updated_at)
                   values (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)""",
                (skill_id, source, source_id, kind, name, description, license_name, homepage, stars, now, now),
            )
            self._conn.commit()
            return dict(self._conn.execute("select * from skills where id=?", (skill_id,)).fetchone())

    def has_current_version(
        self, skill_id: str, commit_sha: str, scanner_version: str, ruleset_version: str
    ) -> bool:
        with self._lock:
            row = self._conn.execute(
                """select 1 from versions where skill_id=? and commit_sha=?
                   and scanner_version=? and ruleset_version=? and scanned_at is not null""",
                (skill_id, commit_sha, scanner_version, ruleset_version),
            ).fetchone()
            return row is not None

    def record_version_scan(
        self,
        *,
        skill_id: str,
        commit_sha: str,
        scan: ScanResult,
        tag: str | None = None,
        tree_hash: str | None = None,
        snapshot_key: str | None = None,
        size_bytes: int = 0,
        file_count: int = 0,
        declared_tools: list[str] | None = None,
        summary: str | None = None,
    ) -> dict[str, Any]:
        now = _now_iso()
        with self._lock:
            prev_row = self._conn.execute(
                "select safety_grade from versions where skill_id=? and commit_sha != ? and scanned_at is not null order by created_at desc limit 1",
                (skill_id, commit_sha),
            ).fetchone()
            prev_grade = prev_row["safety_grade"] if prev_row else None
            regression = bool(
                prev_grade and GRADE_RANK.get(scan.safety_grade, 0) > GRADE_RANK.get(prev_grade, 0)
            )

            existing = self._conn.execute(
                "select id from versions where skill_id=? and commit_sha=?",
                (skill_id, commit_sha),
            ).fetchone()
            if existing:
                version_id = existing["id"]
                self._conn.execute(
                    """update versions set tag=coalesce(?, tag), tree_hash=coalesce(?, tree_hash),
                       snapshot_key=coalesce(?, snapshot_key), size_bytes=?, file_count=?,
                       declared_tools=?, scanner_version=?, ruleset_version=?,
                       safety_score=?, safety_grade=?, permissions=?, summary=coalesce(?, summary),
                       grade_regression=?, previous_grade=?, scanned_at=? where id=?""",
                    (
                        tag, tree_hash, snapshot_key, size_bytes, file_count,
                        json.dumps(declared_tools or []), scan.scanner_version, scan.ruleset_version,
                        scan.safety_score, scan.safety_grade, json.dumps(scan.permissions),
                        summary, 1 if regression else 0, prev_grade, now, version_id,
                    ),
                )
                self._conn.execute("delete from findings where version_id=?", (version_id,))
            else:
                version_id = _new_id()
                self._conn.execute(
                    """insert into versions (
                         id, skill_id, commit_sha, tag, tree_hash, snapshot_key, size_bytes, file_count,
                         declared_tools, scanner_version, ruleset_version, safety_score, safety_grade,
                         permissions, summary, grade_regression, previous_grade, scanned_at, created_at
                       ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        version_id, skill_id, commit_sha, tag, tree_hash, snapshot_key, size_bytes, file_count,
                        json.dumps(declared_tools or []), scan.scanner_version, scan.ruleset_version,
                        scan.safety_score, scan.safety_grade, json.dumps(scan.permissions),
                        summary, 1 if regression else 0, prev_grade, now, now,
                    ),
                )

            for finding in scan.findings:
                self._conn.execute(
                    """insert into findings (id, version_id, rule_id, category, severity, file_path, line, snippet_redacted, message, created_at)
                       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        _new_id(), version_id, finding.rule_id, finding.category, finding.severity,
                        finding.file_path, finding.line, finding.snippet_redacted, finding.message, now,
                    ),
                )

            self._conn.execute(
                "update skills set latest_commit_sha=?, updated_at=? where id=?",
                (commit_sha, now, skill_id),
            )
            self._conn.commit()
            ver = dict(self._conn.execute("select * from versions where id=?", (version_id,)).fetchone())

        if regression:
            send_alert(
                "grade_regression",
                "high",
                {"skill_id": skill_id, "sha": commit_sha, "from": prev_grade, "to": scan.safety_grade},
            )
        return ver

    def update_version_summary(self, version_id: str, summary: str) -> None:
        with self._lock:
            self._conn.execute("update versions set summary=? where id=?", (summary[:500], version_id))
            self._conn.commit()

    def save_scores_and_tasks(
        self,
        *,
        version_id: str,
        tasks: list[dict[str, Any]],
        scores: list[dict[str, Any]],
    ) -> None:
        now = _now_iso()
        with self._lock:
            for t in tasks:
                self._conn.execute(
                    """insert into test_tasks (id, version_id, task_key, area, origin, prompt, fixtures, checks, created_at)
                       values (?, ?, ?, ?, ?, ?, ?, ?, ?)
                       on conflict(version_id, task_key) do update set
                         area=excluded.area, origin=excluded.origin, prompt=excluded.prompt,
                         fixtures=excluded.fixtures, checks=excluded.checks""",
                    (
                        _new_id(), version_id, t["task_key"], t["area"], t["origin"],
                        t["prompt"], json.dumps(t.get("fixtures", [])),
                        json.dumps(t.get("checks", [])), now,
                    ),
                )
            for s in scores:
                self._conn.execute(
                    """insert into scores (
                         id, version_id, area, pass_rate, baseline_rate, lift, n_tasks, n_runs,
                         consistency, confidence, label, agent, model, evaluated_at
                       ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                       on conflict(version_id, area, model) do update set
                         pass_rate=excluded.pass_rate, baseline_rate=excluded.baseline_rate,
                         lift=excluded.lift, n_tasks=excluded.n_tasks, n_runs=excluded.n_runs,
                         consistency=excluded.consistency, confidence=excluded.confidence,
                         label=excluded.label, agent=excluded.agent, evaluated_at=excluded.evaluated_at""",
                    (
                        _new_id(), version_id, s["area"], s["pass_rate"], s["baseline_rate"],
                        s["lift"], s["n_tasks"], s["n_runs"], s["consistency"], s["confidence"],
                        s.get("label", "Auto-tested"), s.get("agent", "skillhub-eval"), s["model"], now,
                    ),
                )
            self._conn.commit()

    def _scores_for_version(self, version_id: str) -> list[dict[str, Any]]:
        rows = self._conn.execute(
            "select * from scores where version_id=? order by area", (version_id,)
        ).fetchall()
        return [dict(r) for r in rows]

    def _latest_version_for_skill(self, skill_id: str) -> dict[str, Any] | None:
        row = self._conn.execute(
            "select * from versions where skill_id=? order by created_at desc limit 1", (skill_id,)
        ).fetchone()
        return dict(row) if row else None

    def _build_skill_card(self, skill_row: dict[str, Any]) -> dict[str, Any]:
        ver = self._latest_version_for_skill(skill_row["id"])
        scores = self._scores_for_version(ver["id"]) if ver else []
        version_payload = _format_version_summary(ver, scores) if ver else None
        finding_count = 0
        if ver:
            c = self._conn.execute("select count(*) as c from findings where version_id=?", (ver["id"],)).fetchone()
            finding_count = int(c["c"]) if c else 0
        return {
            "id": skill_row["id"],
            "source": skill_row["source"],
            "source_id": skill_row["source_id"],
            "kind": skill_row["kind"],
            "name": skill_row["name"],
            "description": skill_row["description"],
            "license": skill_row["license"],
            "homepage": skill_row["homepage"],
            "stars": int(skill_row.get("stars") or 0),
            "status": skill_row["status"],
            "first_seen_at": str(skill_row["first_seen_at"]),
            "finding_count": finding_count,
            "version": version_payload,
            "install": {
                "source": f"{skill_row['source']}:{skill_row['source_id']}"
                if skill_row["source"] != "github"
                else f"github.com/{skill_row['source_id']}",
                "pinned_sha": ver["commit_sha"] if ver else None,
                "tree_hash": ver.get("tree_hash") if ver else None,
            },
        }

    def search_skills(
        self,
        *,
        q: str = "",
        kind: str = "",
        min_safety: str = "",
        area: str = "",
        license_filter: str = "",
        sort: str = "safety",
        limit: int = 24,
        offset: int = 0,
    ) -> dict[str, Any]:
        with self._lock:
            rows = [
                dict(r)
                for r in self._conn.execute("select * from skills where status='active'").fetchall()
            ]
            cards = [self._build_skill_card(r) for r in rows]

        q_lower = q.strip().lower()
        area_lower = area.strip().lower()
        lic_lower = license_filter.strip().lower()
        min_rank_map = {"green": 0, "yellow": 1, "red": 2}
        allowed_max_rank = min_rank_map.get(min_safety.lower(), 2) if min_safety else 2

        filtered: list[dict[str, Any]] = []
        for card in cards:
            if kind and card["kind"] != kind:
                continue
            if lic_lower and (card.get("license") or "").lower() != lic_lower:
                continue
            ver = card.get("version")
            if min_safety and ver:
                grade_rank = GRADE_RANK.get(ver.get("safety_grade") or "red", 2)
                if grade_rank > allowed_max_rank:
                    continue
            if area_lower:
                areas = (ver or {}).get("performance", {}).get("areas", {})
                if not any(area_lower in a.lower() for a in areas):
                    continue
            if q_lower:
                hay = " ".join([
                    card.get("name") or "",
                    card.get("description") or "",
                    card.get("source_id") or "",
                    (ver or {}).get("summary") or "",
                    " ".join(((ver or {}).get("performance", {}).get("areas", {})).keys()),
                ]).lower()
                if q_lower not in hay and not all(tok in hay for tok in q_lower.split()):
                    continue
            filtered.append(card)

        if sort == "stars":
            filtered.sort(key=lambda c: c.get("stars", 0), reverse=True)
        elif sort == "recent":
            filtered.sort(key=lambda c: c.get("first_seen_at", ""), reverse=True)
        elif sort == "performance":
            filtered.sort(
                key=lambda c: ((c.get("version") or {}).get("performance", {}).get("overall") or -1),
                reverse=True,
            )
        elif sort == "flagged":
            filtered.sort(
                key=lambda c: (
                    -GRADE_RANK.get((c.get("version") or {}).get("safety_grade") or "green", 0),
                    ((c.get("version") or {}).get("safety_score") or 0),
                )
            )
        else:  # safety (default)
            filtered.sort(
                key=lambda c: (
                    GRADE_RANK.get((c.get("version") or {}).get("safety_grade") or "red", 2),
                    -((c.get("version") or {}).get("safety_score") or 0),
                    -c.get("stars", 0),
                )
            )

        total = len(filtered)
        return {"items": filtered[offset : offset + limit], "total": total, "limit": limit, "offset": offset}

    def _resolve_skill_row(self, skill_id_or_name: str) -> dict[str, Any] | None:
        row = self._conn.execute(
            "select * from skills where id=? or lower(name)=lower(?) or lower(source_id)=lower(?) limit 1",
            (skill_id_or_name, skill_id_or_name, skill_id_or_name),
        ).fetchone()
        return dict(row) if row else None

    def get_skill_detail(self, skill_id_or_name: str) -> dict[str, Any] | None:
        with self._lock:
            skill_row = self._resolve_skill_row(skill_id_or_name)
            if not skill_row:
                return None
            card = self._build_skill_card(skill_row)
            versions_rows = [
                dict(r)
                for r in self._conn.execute(
                    "select * from versions where skill_id=? order by created_at desc",
                    (skill_row["id"],),
                ).fetchall()
            ]
            history = [
                {
                    "commit_sha": v["commit_sha"],
                    "tag": v.get("tag"),
                    "safety_score": v.get("safety_score"),
                    "safety_grade": v.get("safety_grade"),
                    "grade_regression": bool(v.get("grade_regression")),
                    "previous_grade": v.get("previous_grade"),
                    "scanned_at": v.get("scanned_at"),
                    "scanner_version": v.get("scanner_version"),
                    "ruleset_version": v.get("ruleset_version"),
                }
                for v in versions_rows
            ]
            claims = [
                {"github_username": c["github_username"], "status": c["status"], "verified_at": c["verified_at"]}
                for c in self._conn.execute(
                    "select github_username, status, verified_at from claims where skill_id=?",
                    (skill_row["id"],),
                ).fetchall()
            ]
            card["version_history"] = history
            card["claims"] = claims
            if card.get("version"):
                full_ver = self.get_version_report(skill_row["id"], card["version"]["commit_sha"])
                if full_ver:
                    card["findings"] = full_ver["findings"]
                    card["tests"] = full_ver["tests"]
            return card

    def get_version_report(self, skill_id_or_name: str, sha: str) -> dict[str, Any] | None:
        with self._lock:
            skill_row = self._resolve_skill_row(skill_id_or_name)
            if not skill_row:
                return None
            ver = self._conn.execute(
                "select * from versions where skill_id=? and (commit_sha=? or commit_sha like ?) order by created_at desc limit 1",
                (skill_row["id"], sha, f"{sha}%"),
            ).fetchone()
            if not ver:
                return None
            ver_dict = dict(ver)
            scores = self._scores_for_version(ver_dict["id"])
            finding_rows = [
                dict(r)
                for r in self._conn.execute(
                    "select * from findings where version_id=? order by case severity when 'critical' then 0 when 'high' then 1 when 'medium' then 2 when 'low' then 3 else 4 end, file_path, line",
                    (ver_dict["id"],),
                ).fetchall()
            ]
            findings = []
            for f in finding_rows:
                replies = [
                    dict(rep)
                    for rep in self._conn.execute(
                        "select id, author_handle, body, verified_owner, created_at from finding_replies where finding_id=? order by created_at",
                        (f["id"],),
                    ).fetchall()
                ]
                for rep in replies:
                    rep["verified_owner"] = bool(rep["verified_owner"])
                f["replies"] = replies
                findings.append(f)

            tests = [
                {
                    "id": t["id"],
                    "task_key": t["task_key"],
                    "area": t["area"],
                    "origin": t["origin"],
                    "prompt": t["prompt"],
                    "fixtures": _parse_json(t["fixtures"], []),
                    "checks": _parse_json(t["checks"], []),
                }
                for t in self._conn.execute(
                    "select * from test_tasks where version_id=? order by area, task_key",
                    (ver_dict["id"],),
                ).fetchall()
            ]
            return {
                "skill": {
                    "id": skill_row["id"],
                    "name": skill_row["name"],
                    "source": skill_row["source"],
                    "source_id": skill_row["source_id"],
                    "kind": skill_row["kind"],
                    "license": skill_row["license"],
                    "status": skill_row["status"],
                },
                "version": _format_version_summary(ver_dict, scores),
                "findings": findings,
                "tests": tests,
                "install": {
                    "source": f"github.com/{skill_row['source_id']}"
                    if skill_row["source"] == "github"
                    else f"{skill_row['source']}:{skill_row['source_id']}",
                    "pinned_sha": ver_dict["commit_sha"],
                    "tree_hash": ver_dict.get("tree_hash"),
                },
            }

    def recommend_skills(self, *, task: str = "", area: str = "", min_safety: str = "yellow", limit: int = 5) -> list[dict[str, Any]]:
        """Rank non-red skills matching the task description / area, emphasizing lift + confidence."""
        safe_max = "green" if min_safety.lower() == "green" else "yellow"
        data = self.search_skills(min_safety=safe_max, limit=200)
        tokens = [t.lower() for t in task.replace(",", " ").replace(".", " ").split() if len(t) > 2]
        target_area = area.strip().lower()

        scored_items: list[tuple[float, dict[str, Any]]] = []
        for card in data["items"]:
            ver = card.get("version") or {}
            grade = ver.get("safety_grade")
            if grade == "red":
                continue
            areas: dict[str, Any] = ver.get("performance", {}).get("areas", {})
            hay = " ".join([
                card.get("name") or "",
                card.get("description") or "",
                ver.get("summary") or "",
                " ".join(areas.keys()),
            ]).lower()
            text_hits = sum(1 for tok in tokens if tok in hay)
            area_score = 0.0
            if target_area and target_area in areas:
                info = areas[target_area]
                area_score = info["pass_rate"] * 60 + info["lift"] * 40
            elif areas:
                matched = [v for k, v in areas.items() if any(tok in k.lower() for tok in tokens)]
                pool = matched if matched else list(areas.values())
                best = max(pool, key=lambda x: x["pass_rate"] + x["lift"])
                area_score = best["pass_rate"] * 45 + best["lift"] * 30
            if tokens and text_hits == 0 and not (target_area and target_area in areas):
                continue
            safety_bonus = 20 if grade == "green" else 5
            rank_score = area_score + text_hits * 12 + safety_bonus + (ver.get("safety_score") or 0) * 0.1
            scored_items.append((rank_score, card))

        scored_items.sort(key=lambda pair: pair[0], reverse=True)
        return [card for _, card in scored_items[:limit]]

    def get_stats(self) -> dict[str, Any]:
        with self._lock:
            total_skills = int(self._conn.execute("select count(*) from skills where status='active'").fetchone()[0])
            delisted = int(self._conn.execute("select count(*) from skills where status != 'active'").fetchone()[0])
            rows = [dict(r) for r in self._conn.execute("select * from skills where status='active'").fetchall()]
            grades = {"green": 0, "yellow": 0, "red": 0, "unscanned": 0}
            kinds = {"skill": 0, "mcp_server": 0}
            category_counts: dict[str, int] = {}
            area_set: set[str] = set()
            for r in rows:
                kinds[r["kind"]] = kinds.get(r["kind"], 0) + 1
                ver = self._latest_version_for_skill(r["id"])
                if not ver or not ver.get("safety_grade"):
                    grades["unscanned"] += 1
                    continue
                grades[ver["safety_grade"]] += 1
                for f in self._conn.execute("select distinct category from findings where version_id=?", (ver["id"],)).fetchall():
                    cat = f["category"] or "general"
                    category_counts[cat] = category_counts.get(cat, 0) + 1
                for s in self._conn.execute("select distinct area from scores where version_id=?", (ver["id"],)).fetchall():
                    area_set.add(s["area"])
            flagged = grades["yellow"] + grades["red"]
            flagged_pct = round((flagged / total_skills) * 100, 1) if total_skills else 0.0
            red_pct = round((grades["red"] / total_skills) * 100, 1) if total_skills else 0.0
            job_counts = {
                row["state"]: int(row["c"])
                for row in self._conn.execute("select state, count(*) as c from jobs group by state").fetchall()
            }
            open_takedowns = int(self._conn.execute("select count(*) from takedowns where status in ('open','reviewing')").fetchone()[0])
            return {
                "total_skills": total_skills,
                "delisted_or_takedown": delisted,
                "grades": grades,
                "flagged_count": flagged,
                "flagged_pct": flagged_pct,
                "red_pct": red_pct,
                "kinds": kinds,
                "findings_by_category": category_counts,
                "areas": sorted(area_set),
                "queue": job_counts,
                "open_takedowns": open_takedowns,
                "backend": self.backend_name,
            }

    def create_claim(
        self,
        *,
        skill_id: str,
        github_username: str,
        contact_email: str | None,
        verification_method: str,
        notes: str | None = None,
    ) -> dict[str, Any]:
        token = f"skillhub-verify={uuid.uuid4().hex}"
        now = _now_iso()
        claim_id = _new_id()
        with self._lock:
            self._conn.execute(
                """insert into claims (id, skill_id, github_username, contact_email, verification_method, verification_token, status, notes, created_at)
                   values (?, ?, ?, ?, ?, ?, 'pending', ?, ?)""",
                (claim_id, skill_id, github_username, contact_email, verification_method, token, notes, now),
            )
            self._conn.commit()
            return dict(self._conn.execute("select * from claims where id=?", (claim_id,)).fetchone())

    def create_takedown(
        self,
        *,
        source_id: str,
        requester_name: str,
        requester_email: str,
        reason: str,
    ) -> dict[str, Any]:
        now = _now_iso()
        takedown_id = _new_id()
        with self._lock:
            skill = self._resolve_skill_row(source_id)
            skill_id = skill["id"] if skill else None
            trail = [{"at": now, "action": "opened", "by": requester_email}]
            self._conn.execute(
                """insert into takedowns (id, skill_id, source_id, requester_name, requester_email, reason, status, audit_trail, created_at)
                   values (?, ?, ?, ?, ?, ?, 'open', ?, ?)""",
                (takedown_id, skill_id, source_id, requester_name, requester_email, reason, json.dumps(trail), now),
            )
            self._conn.commit()
            row = dict(self._conn.execute("select * from takedowns where id=?", (takedown_id,)).fetchone())
            row["audit_trail"] = _parse_json(row["audit_trail"], [])
            return row

    def list_takedowns(self) -> list[dict[str, Any]]:
        with self._lock:
            rows = [dict(r) for r in self._conn.execute("select * from takedowns order by created_at desc").fetchall()]
            for r in rows:
                r["audit_trail"] = _parse_json(r["audit_trail"], [])
            return rows

    def set_skill_status(self, skill_id_or_name: str, status: str, reason: str = "") -> dict[str, Any] | None:
        with self._lock:
            skill = self._resolve_skill_row(skill_id_or_name)
            if not skill:
                return None
            self._conn.execute(
                "update skills set status=?, status_reason=?, updated_at=? where id=?",
                (status, reason, _now_iso(), skill["id"]),
            )
            self._conn.commit()
            return dict(self._conn.execute("select * from skills where id=?", (skill["id"],)).fetchone())

    def add_finding_reply(self, finding_id: str, author_handle: str, body: str, verified_owner: bool = False) -> dict[str, Any] | None:
        now = _now_iso()
        reply_id = _new_id()
        with self._lock:
            exists = self._conn.execute("select 1 from findings where id=?", (finding_id,)).fetchone()
            if not exists:
                return None
            self._conn.execute(
                "insert into finding_replies (id, finding_id, author_handle, body, verified_owner, created_at) values (?, ?, ?, ?, ?, ?)",
                (reply_id, finding_id, author_handle, body[:2000], 1 if verified_owner else 0, now),
            )
            self._conn.commit()
            row = dict(self._conn.execute("select * from finding_replies where id=?", (reply_id,)).fetchone())
            row["verified_owner"] = bool(row["verified_owner"])
            return row

    # ---------------- Queue Operations ----------------

    def enqueue_job(
        self,
        *,
        job_type: str,
        payload: dict[str, Any],
        dedupe_key: str | None = None,
        priority: int = 100,
        max_attempts: int = 5,
        delay_seconds: int = 0,
    ) -> dict[str, Any] | None:
        now = _now_iso()
        run_after = _future_iso(delay_seconds) if delay_seconds > 0 else now
        with self._lock:
            try:
                cur = self._conn.execute(
                    """insert into jobs (type, payload, dedupe_key, priority, state, attempts, max_attempts, run_after, created_at, updated_at)
                       values (?, ?, ?, ?, 'queued', 0, ?, ?, ?, ?)""",
                    (job_type, json.dumps(payload), dedupe_key, priority, max_attempts, run_after, now, now),
                )
                self._conn.commit()
                row = dict(self._conn.execute("select * from jobs where id=?", (cur.lastrowid,)).fetchone())
                row["payload"] = _parse_json(row["payload"], {})
                return row
            except sqlite3.IntegrityError:
                return None

    def claim_job(
        self,
        worker_id: str,
        *,
        job_types: list[str] | None = None,
        lease_seconds: int = 600,
    ) -> dict[str, Any] | None:
        now = _now_iso()
        lease_until = _future_iso(lease_seconds)
        with self._lock:
            self._conn.execute("begin immediate")
            try:
                if job_types:
                    placeholders = ",".join("?" for _ in job_types)
                    candidate = self._conn.execute(
                        f"""select id from jobs where state='queued' and run_after<=? and type in ({placeholders})
                            order by priority asc, id asc limit 1""",
                        (now, *job_types),
                    ).fetchone()
                else:
                    candidate = self._conn.execute(
                        "select id from jobs where state='queued' and run_after<=? order by priority asc, id asc limit 1",
                        (now,),
                    ).fetchone()
                if not candidate:
                    self._conn.commit()
                    return None
                self._conn.execute(
                    """update jobs set state='running', locked_by=?, lease_until=?, attempts=attempts+1, updated_at=?
                       where id=?""",
                    (worker_id, lease_until, now, candidate["id"]),
                )
                self._conn.commit()
                row = dict(self._conn.execute("select * from jobs where id=?", (candidate["id"],)).fetchone())
                row["payload"] = _parse_json(row["payload"], {})
                return row
            except Exception:
                self._conn.rollback()
                raise

    def heartbeat_job(self, job_id: int, worker_id: str, lease_seconds: int = 600) -> bool:
        with self._lock:
            cur = self._conn.execute(
                "update jobs set lease_until=?, updated_at=? where id=? and locked_by=? and state='running'",
                (_future_iso(lease_seconds), _now_iso(), job_id, worker_id),
            )
            self._conn.commit()
            return cur.rowcount > 0

    def complete_job(self, job_id: int, worker_id: str) -> None:
        with self._lock:
            self._conn.execute(
                "update jobs set state='done', lease_until=null, locked_by=null, updated_at=? where id=? and locked_by=?",
                (_now_iso(), job_id, worker_id),
            )
            self._conn.commit()

    def fail_job(self, job_id: int, worker_id: str, error: str) -> str:
        with self._lock:
            row = self._conn.execute("select attempts, max_attempts from jobs where id=?", (job_id,)).fetchone()
            if not row:
                return "missing"
            attempts, max_attempts = int(row["attempts"]), int(row["max_attempts"])
            if attempts >= max_attempts:
                new_state = "dead"
                self._conn.execute(
                    "update jobs set state='dead', last_error=?, lease_until=null, locked_by=null, updated_at=? where id=? and locked_by=?",
                    (error[:1000], _now_iso(), job_id, worker_id),
                )
                self._conn.commit()
                send_alert("dead_job", "high", {"job_id": job_id, "error": error[:300]})
                return new_state
            delay = compute_backoff_seconds(attempts)
            self._conn.execute(
                "update jobs set state='queued', last_error=?, run_after=?, lease_until=null, locked_by=null, updated_at=? where id=? and locked_by=?",
                (error[:1000], _future_iso(delay), _now_iso(), job_id, worker_id),
            )
            self._conn.commit()
            return "queued"

    def reap_expired_leases(self) -> int:
        now = _now_iso()
        with self._lock:
            cur = self._conn.execute(
                """update jobs set state=case when attempts>=max_attempts then 'dead' else 'queued' end,
                   lease_until=null, locked_by=null, updated_at=?
                   where state='running' and lease_until is not null and lease_until < ?""",
                (now, now),
            )
            self._conn.commit()
            return cur.rowcount

    def list_jobs(self, state: str = "", limit: int = 50) -> list[dict[str, Any]]:
        with self._lock:
            if state:
                rows = self._conn.execute("select * from jobs where state=? order by id desc limit ?", (state, limit)).fetchall()
            else:
                rows = self._conn.execute("select * from jobs order by id desc limit ?", (limit,)).fetchall()
            out = []
            for r in rows:
                d = dict(r)
                d["payload"] = _parse_json(d["payload"], {})
                out.append(d)
            return out

    def retry_dead_jobs(self, job_id: int | None = None) -> int:
        now = _now_iso()
        with self._lock:
            if job_id is not None:
                cur = self._conn.execute(
                    "update jobs set state='queued', attempts=0, run_after=?, lease_until=null, locked_by=null, updated_at=? where id=? and state in ('dead','failed')",
                    (now, now, job_id),
                )
            else:
                cur = self._conn.execute(
                    "update jobs set state='queued', attempts=0, run_after=?, lease_until=null, locked_by=null, updated_at=? where state in ('dead','failed')",
                    (now, now),
                )
            self._conn.commit()
            return cur.rowcount

    def requeue_outdated_versions(self, scanner_version: str, ruleset_version: str) -> int:
        with self._lock:
            rows = self._conn.execute(
                """select s.source, s.source_id, s.id as skill_id, v.commit_sha
                   from versions v join skills s on s.id=v.skill_id
                   where s.status='active' and (v.scanner_version != ? or v.ruleset_version != ?)""",
                (scanner_version, ruleset_version),
            ).fetchall()
        count = 0
        for r in rows:
            job = self.enqueue_job(
                job_type="fetch",
                payload={"source": r["source"], "source_id": r["source_id"], "commit_sha": r["commit_sha"]},
                dedupe_key=f"fetch:{r['source']}:{r['source_id']}:{r['commit_sha']}:{scanner_version}:{ruleset_version}",
            )
            if job:
                count += 1
        return count

    def get_cursor(self, source: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute("select * from crawler_cursors where source=?", (source,)).fetchone()
            if not row:
                return None
            d = dict(row)
            d["metadata"] = _parse_json(d["metadata"], {})
            return d

    def set_cursor(self, source: str, cursor: str | None, etag: str | None = None, metadata: dict[str, Any] | None = None) -> None:
        now = _now_iso()
        with self._lock:
            self._conn.execute(
                """insert into crawler_cursors (source, cursor, etag, metadata, updated_at)
                   values (?, ?, ?, ?, ?)
                   on conflict(source) do update set cursor=excluded.cursor, etag=excluded.etag, metadata=excluded.metadata, updated_at=excluded.updated_at""",
                (source, cursor, etag, json.dumps(metadata or {}), now),
            )
            self._conn.commit()

    def create_api_key(self, owner: str, tier: str = "free", rate_limit_per_min: int = 60, pepper: str = "") -> tuple[str, dict[str, Any]]:
        raw_key = f"sh_{uuid.uuid4().hex}"
        key_hash = hash_api_key(raw_key, pepper)
        now = _now_iso()
        rec_id = _new_id()
        with self._lock:
            self._conn.execute(
                "insert into api_keys (id, key_hash, key_prefix, owner, tier, rate_limit_per_min, revoked, created_at) values (?, ?, ?, ?, ?, ?, 0, ?)",
                (rec_id, key_hash, raw_key[:10], owner, tier, rate_limit_per_min, now),
            )
            self._conn.commit()
            row = dict(self._conn.execute("select id, key_prefix, owner, tier, rate_limit_per_min, revoked, created_at from api_keys where id=?", (rec_id,)).fetchone())
        return raw_key, row

    def verify_api_key(self, raw_key: str, pepper: str = "") -> dict[str, Any] | None:
        key_hash = hash_api_key(raw_key, pepper)
        with self._lock:
            row = self._conn.execute(
                "select id, owner, tier, rate_limit_per_min, revoked from api_keys where key_hash=?",
                (key_hash,),
            ).fetchone()
            if not row or row["revoked"]:
                return None
            self._conn.execute("update api_keys set last_used_at=? where id=?", (_now_iso(), row["id"]))
            self._conn.commit()
            return dict(row)


class PostgresRepository(SQLiteRepository):
    """Production Supabase Postgres repository using psycopg3 ConnectionPool & SKIP LOCKED.

    Overrides SQL execution paths with native Postgres types, UUIDs, JSONB,
    and real `FOR UPDATE SKIP LOCKED` job claiming.
    """

    backend_name = "postgres"

    def __init__(self, database_url: str) -> None:
        from psycopg.rows import dict_row
        from psycopg_pool import ConnectionPool

        self.database_url = database_url
        self._pool = ConnectionPool(
            conninfo=database_url,
            min_size=1,
            max_size=10,
            kwargs={"row_factory": dict_row, "autocommit": False},
        )

    def close(self) -> None:
        self._pool.close()

    def count_skills(self) -> int:
        with self._pool.connection() as conn:
            row = conn.execute("select count(*) as c from skills").fetchone()
            return int(row["c"]) if row else 0

    def upsert_skill(
        self,
        *,
        source: str,
        source_id: str,
        kind: str,
        name: str,
        description: str | None = None,
        license_name: str | None = None,
        homepage: str | None = None,
        stars: int = 0,
    ) -> dict[str, Any]:
        with self._pool.connection() as conn:
            row = conn.execute(
                """insert into skills (source, source_id, kind, name, description, license, homepage, stars)
                   values (%s, %s, %s, %s, %s, %s, %s, %s)
                   on conflict (source, source_id) do update set
                     name=excluded.name,
                     description=coalesce(excluded.description, skills.description),
                     license=coalesce(excluded.license, skills.license),
                     homepage=coalesce(excluded.homepage, skills.homepage),
                     stars=excluded.stars,
                     updated_at=now()
                   returning *""",
                (source, source_id, kind, name, description, license_name, homepage, stars),
            ).fetchone()
            conn.commit()
            return dict(row)

    def has_current_version(
        self, skill_id: str, commit_sha: str, scanner_version: str, ruleset_version: str
    ) -> bool:
        with self._pool.connection() as conn:
            row = conn.execute(
                """select 1 from versions where skill_id=%s and commit_sha=%s
                   and scanner_version=%s and ruleset_version=%s and scanned_at is not null""",
                (skill_id, commit_sha, scanner_version, ruleset_version),
            ).fetchone()
            return row is not None

    def record_version_scan(
        self,
        *,
        skill_id: str,
        commit_sha: str,
        scan: ScanResult,
        tag: str | None = None,
        tree_hash: str | None = None,
        snapshot_key: str | None = None,
        size_bytes: int = 0,
        file_count: int = 0,
        declared_tools: list[str] | None = None,
        summary: str | None = None,
    ) -> dict[str, Any]:
        with self._pool.connection() as conn:
            prev_row = conn.execute(
                "select safety_grade from versions where skill_id=%s and commit_sha != %s and scanned_at is not null order by created_at desc limit 1",
                (skill_id, commit_sha),
            ).fetchone()
            prev_grade = prev_row["safety_grade"] if prev_row else None
            regression = bool(
                prev_grade and GRADE_RANK.get(scan.safety_grade, 0) > GRADE_RANK.get(prev_grade, 0)
            )
            ver = conn.execute(
                """insert into versions (
                     skill_id, commit_sha, tag, tree_hash, snapshot_key, size_bytes, file_count,
                     declared_tools, scanner_version, ruleset_version, safety_score, safety_grade,
                     permissions, summary, grade_regression, previous_grade, scanned_at
                   ) values (%s,%s,%s,%s,%s,%s,%s,%s::jsonb,%s,%s,%s,%s,%s::jsonb,%s,%s,%s,now())
                   on conflict (skill_id, commit_sha) do update set
                     tag=coalesce(excluded.tag, versions.tag),
                     tree_hash=coalesce(excluded.tree_hash, versions.tree_hash),
                     snapshot_key=coalesce(excluded.snapshot_key, versions.snapshot_key),
                     size_bytes=excluded.size_bytes,
                     file_count=excluded.file_count,
                     declared_tools=excluded.declared_tools,
                     scanner_version=excluded.scanner_version,
                     ruleset_version=excluded.ruleset_version,
                     safety_score=excluded.safety_score,
                     safety_grade=excluded.safety_grade,
                     permissions=excluded.permissions,
                     summary=coalesce(excluded.summary, versions.summary),
                     grade_regression=excluded.grade_regression,
                     previous_grade=excluded.previous_grade,
                     scanned_at=now()
                   returning *""",
                (
                    skill_id, commit_sha, tag, tree_hash, snapshot_key, size_bytes, file_count,
                    json.dumps(declared_tools or []), scan.scanner_version, scan.ruleset_version,
                    scan.safety_score, scan.safety_grade, json.dumps(scan.permissions),
                    summary, regression, prev_grade,
                ),
            ).fetchone()
            version_id = ver["id"]
            conn.execute("delete from findings where version_id=%s", (version_id,))
            for f in scan.findings:
                conn.execute(
                    """insert into findings (version_id, rule_id, category, severity, file_path, line, snippet_redacted, message)
                       values (%s,%s,%s,%s,%s,%s,%s,%s)""",
                    (version_id, f.rule_id, f.category, f.severity, f.file_path, f.line, f.snippet_redacted, f.message),
                )
            conn.execute("update skills set latest_commit_sha=%s, updated_at=now() where id=%s", (commit_sha, skill_id))
            conn.commit()
        if regression:
            send_alert("grade_regression", "high", {"skill_id": skill_id, "sha": commit_sha, "from": prev_grade, "to": scan.safety_grade})
        return dict(ver)

    def enqueue_job(
        self,
        *,
        job_type: str,
        payload: dict[str, Any],
        dedupe_key: str | None = None,
        priority: int = 100,
        max_attempts: int = 5,
        delay_seconds: int = 0,
    ) -> dict[str, Any] | None:
        with self._pool.connection() as conn:
            row = conn.execute(
                """insert into jobs (type, payload, dedupe_key, priority, max_attempts, run_after)
                   values (%s, %s::jsonb, %s, %s, %s, now() + (%s || ' seconds')::interval)
                   on conflict (dedupe_key) do nothing
                   returning *""",
                (job_type, json.dumps(payload), dedupe_key, priority, max_attempts, delay_seconds),
            ).fetchone()
            conn.commit()
            return dict(row) if row else None

    def claim_job(
        self,
        worker_id: str,
        *,
        job_types: list[str] | None = None,
        lease_seconds: int = 600,
    ) -> dict[str, Any] | None:
        """Exact Postgres FOR UPDATE SKIP LOCKED claim query from spec section 7."""
        with self._pool.connection() as conn:
            if job_types:
                row = conn.execute(
                    """update jobs set state='running', locked_by=%s,
                          lease_until=now() + (%s || ' seconds')::interval,
                          attempts=attempts+1, updated_at=now()
                       where id = (
                         select id from jobs
                         where state='queued' and run_after<=now() and type = any(%s)
                         order by priority asc, id asc
                         for update skip locked
                         limit 1
                       )
                       returning *""",
                    (worker_id, lease_seconds, job_types),
                ).fetchone()
            else:
                row = conn.execute(
                    """update jobs set state='running', locked_by=%s,
                          lease_until=now() + (%s || ' seconds')::interval,
                          attempts=attempts+1, updated_at=now()
                       where id = (
                         select id from jobs
                         where state='queued' and run_after<=now()
                         order by priority asc, id asc
                         for update skip locked
                         limit 1
                       )
                       returning *""",
                    (worker_id, lease_seconds),
                ).fetchone()
            conn.commit()
            return dict(row) if row else None

    def heartbeat_job(self, job_id: int, worker_id: str, lease_seconds: int = 600) -> bool:
        with self._pool.connection() as conn:
            cur = conn.execute(
                "update jobs set lease_until=now() + (%s || ' seconds')::interval, updated_at=now() where id=%s and locked_by=%s and state='running'",
                (lease_seconds, job_id, worker_id),
            )
            conn.commit()
            return cur.rowcount > 0

    def complete_job(self, job_id: int, worker_id: str) -> None:
        with self._pool.connection() as conn:
            conn.execute(
                "update jobs set state='done', lease_until=null, locked_by=null, updated_at=now() where id=%s and locked_by=%s",
                (job_id, worker_id),
            )
            conn.commit()

    def fail_job(self, job_id: int, worker_id: str, error: str) -> str:
        with self._pool.connection() as conn:
            row = conn.execute("select attempts, max_attempts from jobs where id=%s", (job_id,)).fetchone()
            if not row:
                return "missing"
            if int(row["attempts"]) >= int(row["max_attempts"]):
                conn.execute(
                    "update jobs set state='dead', last_error=%s, lease_until=null, locked_by=null, updated_at=now() where id=%s and locked_by=%s",
                    (error[:1000], job_id, worker_id),
                )
                conn.commit()
                send_alert("dead_job", "high", {"job_id": job_id, "error": error[:300]})
                return "dead"
            delay = compute_backoff_seconds(int(row["attempts"]))
            conn.execute(
                "update jobs set state='queued', last_error=%s, run_after=now() + (%s || ' seconds')::interval, lease_until=null, locked_by=null, updated_at=now() where id=%s and locked_by=%s",
                (error[:1000], delay, job_id, worker_id),
            )
            conn.commit()
            return "queued"

    def reap_expired_leases(self) -> int:
        with self._pool.connection() as conn:
            cur = conn.execute(
                """update jobs set state=case when attempts>=max_attempts then 'dead' else 'queued' end,
                      lease_until=null, locked_by=null, updated_at=now()
                   where state='running' and lease_until is not null and lease_until < now()"""
            )
            conn.commit()
            return cur.rowcount

    def search_skills(self, *, q: str = "", kind: str = "", min_safety: str = "", area: str = "", license_filter: str = "", sort: str = "safety", limit: int = 24, offset: int = 0) -> dict[str, Any]:
        with self._pool.connection() as conn:
            skills = [dict(r) for r in conn.execute("select * from skills where status='active'").fetchall()]
            cards = []
            for s in skills:
                ver = conn.execute("select * from versions where skill_id=%s order by created_at desc limit 1", (s["id"],)).fetchone()
                scores = [dict(x) for x in conn.execute("select * from scores where version_id=%s order by area", (ver["id"],)).fetchall()] if ver else []
                fcount = conn.execute("select count(*) as c from findings where version_id=%s", (ver["id"],)).fetchone()["c"] if ver else 0
                cards.append({
                    "id": str(s["id"]), "source": s["source"], "source_id": s["source_id"],
                    "kind": s["kind"], "name": s["name"], "description": s["description"],
                    "license": s["license"], "homepage": s["homepage"], "stars": int(s["stars"] or 0),
                    "status": s["status"], "first_seen_at": str(s["first_seen_at"]),
                    "finding_count": int(fcount),
                    "version": _format_version_summary(dict(ver), scores) if ver else None,
                    "install": {
                        "source": f"github.com/{s['source_id']}" if s["source"] == "github" else f"{s['source']}:{s['source_id']}",
                        "pinned_sha": ver["commit_sha"] if ver else None,
                        "tree_hash": ver["tree_hash"] if ver else None,
                    },
                })
        # Apply identical filter/sort semantics
        q_lower = q.strip().lower()
        area_lower = area.strip().lower()
        lic_lower = license_filter.strip().lower()
        allowed_max_rank = {"green": 0, "yellow": 1, "red": 2}.get(min_safety.lower(), 2) if min_safety else 2
        filtered = []
        for card in cards:
            if kind and card["kind"] != kind:
                continue
            if lic_lower and (card.get("license") or "").lower() != lic_lower:
                continue
            ver = card.get("version")
            if min_safety and ver and GRADE_RANK.get(ver.get("safety_grade") or "red", 2) > allowed_max_rank:
                continue
            if area_lower and not any(area_lower in a.lower() for a in (ver or {}).get("performance", {}).get("areas", {})):
                continue
            if q_lower:
                hay = " ".join([card.get("name") or "", card.get("description") or "", card.get("source_id") or "", (ver or {}).get("summary") or ""]).lower()
                if q_lower not in hay and not all(tok in hay for tok in q_lower.split()):
                    continue
            filtered.append(card)
        filtered.sort(key=lambda c: (GRADE_RANK.get((c.get("version") or {}).get("safety_grade") or "red", 2), -((c.get("version") or {}).get("safety_score") or 0)))
        if sort == "stars":
            filtered.sort(key=lambda c: c.get("stars", 0), reverse=True)
        elif sort == "flagged":
            filtered.sort(key=lambda c: (-GRADE_RANK.get((c.get("version") or {}).get("safety_grade") or "green", 0), (c.get("version") or {}).get("safety_score") or 0))
        elif sort == "performance":
            filtered.sort(key=lambda c: ((c.get("version") or {}).get("performance", {}).get("overall") or -1), reverse=True)
        return {"items": filtered[offset : offset + limit], "total": len(filtered), "limit": limit, "offset": offset}

    def get_stats(self) -> dict[str, Any]:
        with self._pool.connection() as conn:
            total = int(conn.execute("select count(*) as c from skills where status='active'").fetchone()["c"])
            delisted = int(conn.execute("select count(*) as c from skills where status!='active'").fetchone()["c"])
            jobs = {r["state"]: int(r["c"]) for r in conn.execute("select state, count(*) as c from jobs group by state").fetchall()}
            open_td = int(conn.execute("select count(*) as c from takedowns where status in ('open','reviewing')").fetchone()["c"])
        data = self.search_skills(limit=5000)
        grades = {"green": 0, "yellow": 0, "red": 0, "unscanned": 0}
        kinds = {"skill": 0, "mcp_server": 0}
        areas: set[str] = set()
        for c in data["items"]:
            kinds[c["kind"]] = kinds.get(c["kind"], 0) + 1
            ver = c.get("version")
            if not ver or not ver.get("safety_grade"):
                grades["unscanned"] += 1
            else:
                grades[ver["safety_grade"]] += 1
                areas.update(ver.get("performance", {}).get("areas", {}).keys())
        flagged = grades["yellow"] + grades["red"]
        return {
            "total_skills": total,
            "delisted_or_takedown": delisted,
            "grades": grades,
            "flagged_count": flagged,
            "flagged_pct": round((flagged / total) * 100, 1) if total else 0.0,
            "red_pct": round((grades["red"] / total) * 100, 1) if total else 0.0,
            "kinds": kinds,
            "findings_by_category": {},
            "areas": sorted(areas),
            "queue": jobs,
            "open_takedowns": open_td,
            "backend": self.backend_name,
        }

    def get_skill_detail(self, skill_id_or_name: str) -> dict[str, Any] | None:
        with self._pool.connection() as conn:
            s = conn.execute(
                "select * from skills where id::text=%s or lower(name)=lower(%s) or lower(source_id)=lower(%s) limit 1",
                (skill_id_or_name, skill_id_or_name, skill_id_or_name),
            ).fetchone()
            if not s:
                return None
            ver = conn.execute("select * from versions where skill_id=%s order by created_at desc limit 1", (s["id"],)).fetchone()
            history = [dict(v) for v in conn.execute("select commit_sha, tag, safety_score, safety_grade, grade_regression, previous_grade, scanned_at, scanner_version, ruleset_version from versions where skill_id=%s order by created_at desc", (s["id"],)).fetchall()]
            claims = [dict(c) for c in conn.execute("select github_username, status, verified_at from claims where skill_id=%s", (s["id"],)).fetchall()]
        rep = self.get_version_report(str(s["id"]), ver["commit_sha"]) if ver else None
        return {
            "id": str(s["id"]), "source": s["source"], "source_id": s["source_id"], "kind": s["kind"],
            "name": s["name"], "description": s["description"], "license": s["license"],
            "homepage": s["homepage"], "stars": int(s["stars"] or 0), "status": s["status"],
            "first_seen_at": str(s["first_seen_at"]),
            "finding_count": len(rep["findings"]) if rep else 0,
            "version": rep["version"] if rep else None,
            "install": rep["install"] if rep else {"source": s["source_id"], "pinned_sha": None, "tree_hash": None},
            "version_history": history, "claims": claims,
            "findings": rep["findings"] if rep else [],
            "tests": rep["tests"] if rep else [],
        }

    def get_version_report(self, skill_id_or_name: str, sha: str) -> dict[str, Any] | None:
        with self._pool.connection() as conn:
            s = conn.execute(
                "select * from skills where id::text=%s or lower(name)=lower(%s) or lower(source_id)=lower(%s) limit 1",
                (skill_id_or_name, skill_id_or_name, skill_id_or_name),
            ).fetchone()
            if not s:
                return None
            ver = conn.execute(
                "select * from versions where skill_id=%s and (commit_sha=%s or commit_sha like %s) order by created_at desc limit 1",
                (s["id"], sha, f"{sha}%"),
            ).fetchone()
            if not ver:
                return None
            scores = [dict(x) for x in conn.execute("select * from scores where version_id=%s order by area", (ver["id"],)).fetchall()]
            findings = [dict(f) for f in conn.execute("select * from findings where version_id=%s order by severity, file_path, line", (ver["id"],)).fetchall()]
            for f in findings:
                f["id"] = str(f["id"])
                f["replies"] = [dict(r) for r in conn.execute("select id::text, author_handle, body, verified_owner, created_at from finding_replies where finding_id=%s order by created_at", (f["id"],)).fetchall()]
            tests = [dict(t) for t in conn.execute("select id::text, task_key, area, origin, prompt, fixtures, checks from test_tasks where version_id=%s order by area, task_key", (ver["id"],)).fetchall()]
        return {
            "skill": {"id": str(s["id"]), "name": s["name"], "source": s["source"], "source_id": s["source_id"], "kind": s["kind"], "license": s["license"], "status": s["status"]},
            "version": _format_version_summary(dict(ver), scores),
            "findings": findings, "tests": tests,
            "install": {"source": f"github.com/{s['source_id']}" if s["source"] == "github" else f"{s['source']}:{s['source_id']}", "pinned_sha": ver["commit_sha"], "tree_hash": ver["tree_hash"]},
        }

    def save_scores_and_tasks(self, *, version_id: str, tasks: list[dict[str, Any]], scores: list[dict[str, Any]]) -> None:
        with self._pool.connection() as conn:
            for t in tasks:
                conn.execute(
                    """insert into test_tasks (version_id, task_key, area, origin, prompt, fixtures, checks)
                       values (%s,%s,%s,%s,%s,%s::jsonb,%s::jsonb)
                       on conflict (version_id, task_key) do update set
                         area=excluded.area, origin=excluded.origin, prompt=excluded.prompt,
                         fixtures=excluded.fixtures, checks=excluded.checks""",
                    (version_id, t["task_key"], t["area"], t["origin"], t["prompt"], json.dumps(t.get("fixtures", [])), json.dumps(t.get("checks", []))),
                )
            for s in scores:
                conn.execute(
                    """insert into scores (version_id, area, pass_rate, baseline_rate, lift, n_tasks, n_runs, consistency, confidence, label, agent, model)
                       values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                       on conflict (version_id, area, model) do update set
                         pass_rate=excluded.pass_rate, baseline_rate=excluded.baseline_rate, lift=excluded.lift,
                         n_tasks=excluded.n_tasks, n_runs=excluded.n_runs, consistency=excluded.consistency,
                         confidence=excluded.confidence, label=excluded.label, agent=excluded.agent, evaluated_at=now()""",
                    (version_id, s["area"], s["pass_rate"], s["baseline_rate"], s["lift"], s["n_tasks"], s["n_runs"], s["consistency"], s["confidence"], s.get("label", "Auto-tested"), s.get("agent", "skillhub-eval"), s["model"]),
                )
            conn.commit()

    def create_claim(self, *, skill_id: str, github_username: str, contact_email: str | None, verification_method: str, notes: str | None = None) -> dict[str, Any]:
        token = f"skillhub-verify={uuid.uuid4().hex}"
        with self._pool.connection() as conn:
            row = conn.execute(
                """insert into claims (skill_id, github_username, contact_email, verification_method, verification_token, notes)
                   values (%s,%s,%s,%s,%s,%s) returning *""",
                (skill_id, github_username, contact_email, verification_method, token, notes),
            ).fetchone()
            conn.commit()
            return dict(row)

    def create_takedown(self, *, source_id: str, requester_name: str, requester_email: str, reason: str) -> dict[str, Any]:
        with self._pool.connection() as conn:
            s = conn.execute("select id from skills where id::text=%s or lower(name)=lower(%s) or lower(source_id)=lower(%s) limit 1", (source_id, source_id, source_id)).fetchone()
            trail = [{"at": _now_iso(), "action": "opened", "by": requester_email}]
            row = conn.execute(
                "insert into takedowns (skill_id, source_id, requester_name, requester_email, reason, audit_trail) values (%s,%s,%s,%s,%s,%s::jsonb) returning *",
                (s["id"] if s else None, source_id, requester_name, requester_email, reason, json.dumps(trail)),
            ).fetchone()
            conn.commit()
            return dict(row)

    def list_takedowns(self) -> list[dict[str, Any]]:
        with self._pool.connection() as conn:
            return [dict(r) for r in conn.execute("select * from takedowns order by created_at desc").fetchall()]

    def set_skill_status(self, skill_id_or_name: str, status: str, reason: str = "") -> dict[str, Any] | None:
        with self._pool.connection() as conn:
            row = conn.execute(
                "update skills set status=%s, status_reason=%s, updated_at=now() where id::text=%s or lower(name)=lower(%s) or lower(source_id)=lower(%s) returning *",
                (status, reason, skill_id_or_name, skill_id_or_name, skill_id_or_name),
            ).fetchone()
            conn.commit()
            return dict(row) if row else None

    def list_jobs(self, state: str = "", limit: int = 50) -> list[dict[str, Any]]:
        with self._pool.connection() as conn:
            if state:
                return [dict(r) for r in conn.execute("select * from jobs where state=%s order by id desc limit %s", (state, limit)).fetchall()]
            return [dict(r) for r in conn.execute("select * from jobs order by id desc limit %s", (limit,)).fetchall()]

    def retry_dead_jobs(self, job_id: int | None = None) -> int:
        with self._pool.connection() as conn:
            if job_id is not None:
                cur = conn.execute("update jobs set state='queued', attempts=0, run_after=now(), lease_until=null, locked_by=null, updated_at=now() where id=%s and state in ('dead','failed')", (job_id,))
            else:
                cur = conn.execute("update jobs set state='queued', attempts=0, run_after=now(), lease_until=null, locked_by=null, updated_at=now() where state in ('dead','failed')")
            conn.commit()
            return cur.rowcount

    def verify_api_key(self, raw_key: str, pepper: str = "") -> dict[str, Any] | None:
        key_hash = hash_api_key(raw_key, pepper)
        with self._pool.connection() as conn:
            row = conn.execute("select id, owner, tier, rate_limit_per_min, revoked from api_keys where key_hash=%s", (key_hash,)).fetchone()
            if not row or row["revoked"]:
                return None
            conn.execute("update api_keys set last_used_at=now() where id=%s", (row["id"],))
            conn.commit()
            return dict(row)


_repo_singleton: SQLiteRepository | None = None
_repo_lock = threading.Lock()


def get_repository(settings: Settings | None = None) -> SQLiteRepository:
    global _repo_singleton
    cfg = settings or get_settings()
    with _repo_lock:
        if _repo_singleton is None:
            if cfg.uses_postgres:
                _repo_singleton = PostgresRepository(cfg.database_url)
            else:
                _repo_singleton = SQLiteRepository(cfg.resolved_local_db)
        return _repo_singleton


def reset_repository_singleton() -> None:
    global _repo_singleton
    with _repo_lock:
        if _repo_singleton is not None:
            _repo_singleton.close()
            _repo_singleton = None
