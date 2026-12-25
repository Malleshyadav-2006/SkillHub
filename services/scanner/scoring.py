"""Safety score and grade computation implementing spec section 10.3."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from services.scanner.models import Finding, Grade

DEFAULT_RULESET_PATH = Path(__file__).resolve().parents[2] / "rules" / "ruleset.json"


def load_ruleset_config(ruleset_path: Path | None = None) -> dict[str, Any]:
    path = ruleset_path or DEFAULT_RULESET_PATH
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def compute_safety_score(
    findings: list[Finding],
    ruleset_config: dict[str, Any] | None = None,
) -> tuple[int, Grade]:
    """Compute score (0-100) with per-rule penalty caps and grade (green|yellow|red).

    Rules (tunable via rules/ruleset.json):
      - start = 100
      - penalties: critical 60, high 25, medium 8, low 2, info 0 (capped per rule)
      - red if any critical finding OR score < 50
      - yellow if any high finding OR score < 80
      - green otherwise
    """
    cfg = ruleset_config or load_ruleset_config()
    scoring = cfg.get("scoring", {})
    start_score = int(scoring.get("start_score", 100))
    penalties = scoring.get("penalties", {"critical": 60, "high": 25, "medium": 8, "low": 2, "info": 0})
    caps = scoring.get("per_rule_cap", {"critical": 60, "high": 50, "medium": 24, "low": 6, "info": 0})
    thresholds = scoring.get("grade_thresholds", {"red_score_below": 50, "yellow_score_below": 80})

    rule_penalty: dict[str, int] = {}
    has_critical = False
    has_high = False

    for finding in findings:
        sev = finding.severity.lower()
        if sev == "critical":
            has_critical = True
        elif sev == "high":
            has_high = True
        step = int(penalties.get(sev, 0))
        cap = int(caps.get(sev, step))
        prev = rule_penalty.get(finding.rule_id, 0)
        rule_penalty[finding.rule_id] = min(cap, prev + step)

    total_penalty = sum(rule_penalty.values())
    score = max(0, min(100, start_score - total_penalty))

    if has_critical or score < int(thresholds.get("red_score_below", 50)):
        grade: Grade = "red"
    elif has_high or score < int(thresholds.get("yellow_score_below", 80)):
        grade = "yellow"
    else:
        grade = "green"

    return score, grade
