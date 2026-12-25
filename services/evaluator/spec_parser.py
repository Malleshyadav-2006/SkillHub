"""Parser and validator for author/generated `skillhub-tests.yaml` files (spec section 11.2)."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml

ALLOWED_CHECK_TYPES = {
    "file_exists",
    "contains_text",
    "json_schema",
    "xlsx_columns",
    "xlsx_sum",
    "command_exit_code",
    "llm_rubric",
}
ALLOWED_ORIGINS = {"author", "generated", "template", "verified"}


@dataclass(slots=True)
class TestTaskSpec:
    task_key: str
    area: str
    prompt: str
    fixtures: list[str] = field(default_factory=list)
    checks: list[dict[str, Any]] = field(default_factory=list)
    origin: str = "author"

    def to_dict(self) -> dict[str, Any]:
        return {
            "task_key": self.task_key,
            "area": self.area,
            "origin": self.origin,
            "prompt": self.prompt,
            "fixtures": self.fixtures,
            "checks": self.checks,
        }


def parse_tests_yaml(raw_yaml: str, *, default_origin: str = "author") -> list[TestTaskSpec]:
    doc = yaml.safe_load(raw_yaml)
    if not isinstance(doc, dict):
        raise ValueError("skillhub-tests.yaml must be a YAML mapping.")
    if int(doc.get("version", 0)) != 1:
        raise ValueError(f"Unsupported test file version: {doc.get('version')!r} (expected 1)")

    raw_tests = doc.get("tests")
    if not isinstance(raw_tests, list) or not raw_tests:
        raise ValueError("skillhub-tests.yaml must contain a non-empty 'tests' list.")

    tasks: list[TestTaskSpec] = []
    seen_ids: set[str] = set()
    for item in raw_tests:
        if not isinstance(item, dict):
            raise ValueError("Each test entry must be a mapping.")
        tid = str(item.get("id", "")).strip()
        area = str(item.get("area", "")).strip()
        prompt = str(item.get("prompt", "")).strip()
        if not tid or not area or not prompt:
            raise ValueError(f"Test entry missing required id/area/prompt: {item!r}")
        if tid in seen_ids:
            raise ValueError(f"Duplicate test id: {tid!r}")
        seen_ids.add(tid)

        origin = str(item.get("origin", default_origin)).strip().lower()
        if origin not in ALLOWED_ORIGINS:
            raise ValueError(f"Invalid origin {origin!r} in test {tid!r}")

        fixtures = [str(f) for f in (item.get("fixtures") or [])]
        for f in fixtures:
            if f.startswith("/") or ".." in f.replace("\\", "/").split("/"):
                raise ValueError(f"Unsafe fixture path {f!r} in test {tid!r}")

        checks = item.get("checks") or []
        if not isinstance(checks, list) or not checks:
            raise ValueError(f"Test {tid!r} must define at least one check.")
        for chk in checks:
            if not isinstance(chk, dict) or chk.get("type") not in ALLOWED_CHECK_TYPES:
                raise ValueError(f"Unsupported check in test {tid!r}: {chk!r}")

        tasks.append(
            TestTaskSpec(
                task_key=tid,
                area=area,
                prompt=prompt,
                fixtures=fixtures,
                checks=checks,
                origin=origin,
            )
        )
    return tasks


def load_tests_file(path: str | Path, *, default_origin: str = "author") -> list[TestTaskSpec]:
    content = Path(path).read_text(encoding="utf-8")
    return parse_tests_yaml(content, default_origin=default_origin)
