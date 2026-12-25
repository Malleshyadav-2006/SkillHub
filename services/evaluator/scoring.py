"""Performance scoring math implementing spec section 11.4."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from typing import Any


@dataclass(slots=True)
class AreaScore:
    area: str
    pass_rate: float
    baseline_rate: float
    lift: float
    n_tasks: int
    n_runs: int
    consistency: float
    confidence: str
    label: str
    model: str
    agent: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "area": self.area,
            "pass_rate": round(self.pass_rate, 4),
            "baseline_rate": round(self.baseline_rate, 4),
            "lift": round(self.lift, 4),
            "n_tasks": self.n_tasks,
            "n_runs": self.n_runs,
            "consistency": round(self.consistency, 4),
            "confidence": self.confidence,
            "label": self.label,
            "model": self.model,
            "agent": self.agent,
        }


def compute_confidence(n_tasks: int, origins: set[str], model: str) -> str:
    """Spec section 11.4 confidence rules:
      low    : < 5 tasks in area, or generated tests only
      medium : 5-15 tasks, or author tests
      high   : > 15 tasks and verified or author tests, model stated
    """
    only_generated = bool(origins) and origins == {"generated"}
    if n_tasks < 5 or only_generated:
        return "low"
    if n_tasks > 15 and bool(model) and origins.issubset({"verified", "author"}):
        return "high"
    return "medium"


def derive_score_label(origins: set[str]) -> str:
    if origins and origins == {"verified"}:
        return "Verified"
    if "author" in origins:
        return "Author-tested"
    return "Auto-tested"


def aggregate_area_scores(
    run_records: list[dict[str, Any]],
    *,
    model: str,
    agent: str = "skillhub-eval",
) -> tuple[list[AreaScore], float]:
    """Compute per-area pass_rate, baseline_rate, lift, consistency, confidence, and weighted overall.

    Each run record contains: area, task_key, origin, variant ('with_skill'|'baseline'), passed (bool).
    """
    by_area: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for rec in run_records:
        by_area[str(rec["area"])].append(rec)

    area_scores: list[AreaScore] = []
    for area, records in sorted(by_area.items()):
        with_skill = [r for r in records if r["variant"] == "with_skill"]
        baseline = [r for r in records if r["variant"] == "baseline"]
        origins = {str(r.get("origin", "generated")) for r in records}
        task_keys = {str(r["task_key"]) for r in records}

        pass_rate = (sum(1 for r in with_skill if r["passed"]) / len(with_skill)) if with_skill else 0.0
        baseline_rate = (sum(1 for r in baseline if r["passed"]) / len(baseline)) if baseline else 0.0
        lift = pass_rate - baseline_rate

        # Share of tasks whose with_skill runs all agree (all True or all False)
        per_task: dict[str, list[bool]] = defaultdict(list)
        for r in with_skill:
            per_task[str(r["task_key"])].append(bool(r["passed"]))
        consistent_tasks = sum(1 for outcomes in per_task.values() if outcomes and len(set(outcomes)) == 1)
        consistency = (consistent_tasks / len(per_task)) if per_task else 0.0

        area_scores.append(
            AreaScore(
                area=area,
                pass_rate=pass_rate,
                baseline_rate=baseline_rate,
                lift=lift,
                n_tasks=len(task_keys),
                n_runs=len(with_skill),
                consistency=consistency,
                confidence=compute_confidence(len(task_keys), origins, model),
                label=derive_score_label(origins),
                model=model,
                agent=agent,
            )
        )

    total_tasks = sum(s.n_tasks for s in area_scores)
    overall = (
        sum(s.pass_rate * s.n_tasks for s in area_scores) / total_tasks
        if total_tasks > 0
        else 0.0
    )
    return area_scores, round(overall, 4)
