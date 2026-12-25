"""Clean sandbox evaluation runner executing tasks with_skill vs baseline, 3 runs each."""

from __future__ import annotations

import shutil
import tempfile
import time
from pathlib import Path
from typing import Any, Callable

from services.common.redaction import redact_secrets
from services.evaluator.checks import evaluate_all_checks
from services.evaluator.scoring import AreaScore, aggregate_area_scores
from services.evaluator.spec_parser import TestTaskSpec

AgentFn = Callable[[Path, str, str | None], tuple[int, str, int, int]]
# signature: (workspace_dir, prompt, skill_text_or_none) -> (exit_code, transcript, tokens_in, tokens_out)


def run_benchmark_suite(
    tasks: list[TestTaskSpec],
    *,
    fixtures_root: Path,
    skill_text: str,
    agent_fn: AgentFn,
    model: str,
    agent_name: str = "skillhub-eval",
    runs_per_task: int = 3,
    llm_judge: Callable[[str, str], tuple[bool, str]] | None = None,
) -> tuple[list[dict[str, Any]], list[AreaScore], float]:
    """Run every task in isolated temp dirs containing fixtures only (zero secrets)."""
    run_records: list[dict[str, Any]] = []

    for task in tasks:
        for variant in ("with_skill", "baseline"):
            context_skill = skill_text if variant == "with_skill" else None
            for run_idx in range(runs_per_task):
                with tempfile.TemporaryDirectory(prefix=f"skillhub-eval-{variant}-") as tmp:
                    ws = Path(tmp)
                    for rel_fixture in task.fixtures:
                        src = (fixtures_root / rel_fixture).resolve()
                        if src.is_file() and src.is_relative_to(fixtures_root.resolve()):
                            dest = ws / Path(rel_fixture).name
                            shutil.copy2(src, dest)
                    t0 = time.monotonic()
                    exit_code, transcript, tok_in, tok_out = agent_fn(ws, task.prompt, context_skill)
                    duration_ms = int((time.monotonic() - t0) * 1000)
                    passed, check_score, check_results = evaluate_all_checks(
                        ws,
                        task.checks,
                        last_exit_code=exit_code,
                        llm_judge=llm_judge,
                    )
                    run_records.append(
                        {
                            "task_key": task.task_key,
                            "area": task.area,
                            "origin": task.origin,
                            "variant": variant,
                            "run_index": run_idx,
                            "agent": agent_name,
                            "model": model,
                            "passed": passed,
                            "score": check_score,
                            "tokens_in": tok_in,
                            "tokens_out": tok_out,
                            "duration_ms": duration_ms,
                            "transcript_redacted": redact_secrets(transcript, max_len=4000),
                            "checks": [
                                {"type": cr.check_type, "passed": cr.passed, "detail": cr.detail}
                                for cr in check_results
                            ],
                        }
                    )

    scores, overall = aggregate_area_scores(run_records, model=model, agent=agent_name)
    return run_records, scores, overall
