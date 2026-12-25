"""Job queue helpers: exponential backoff, dedupe keys, and state constants."""

from __future__ import annotations

import random

VALID_JOB_TYPES = ("discover", "fetch", "scan", "summarize", "gen_tests", "run_tests", "monitor")
VALID_JOB_STATES = ("queued", "running", "done", "failed", "dead")


def compute_backoff_seconds(attempts: int, base: int = 15, cap: int = 3600) -> int:
    """Exponential backoff with jitter so retries never herd together."""
    exp = min(cap, base * (2 ** max(0, attempts - 1)))
    jitter = random.uniform(0, exp * 0.2)
    return int(min(cap, exp + jitter))


def make_dedupe_key(job_type: str, *parts: str) -> str:
    clean = [str(p).strip().replace(" ", "_") for p in parts if str(p).strip()]
    return ":".join([job_type, *clean])
