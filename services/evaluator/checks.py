"""Deterministic code-based assertions for skill evaluation sandboxes (spec section 11.2)."""

from __future__ import annotations

import json
import math
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable

import jsonschema


@dataclass(slots=True)
class CheckResult:
    check_type: str
    passed: bool
    detail: str


def _safe_resolve(workspace: Path, rel_path: str) -> Path:
    root = workspace.resolve()
    target = (root / rel_path).resolve()
    if not target.is_relative_to(root):
        raise ValueError(f"Check path escapes sandbox workspace: {rel_path!r}")
    return target


def run_check(
    workspace: str | Path,
    check: dict[str, Any],
    *,
    last_exit_code: int | None = None,
    llm_judge: Callable[[str, str], tuple[bool, str]] | None = None,
) -> CheckResult:
    ws = Path(workspace).resolve()
    ctype = str(check["type"])

    if ctype == "file_exists":
        target = _safe_resolve(ws, str(check["path"]))
        ok = target.is_file()
        return CheckResult(ctype, ok, f"{check['path']} {'exists' if ok else 'missing'}")

    if ctype == "contains_text":
        target = _safe_resolve(ws, str(check["path"]))
        if not target.is_file():
            return CheckResult(ctype, False, f"{check['path']} missing")
        needle = str(check["text"])
        haystack = target.read_text(encoding="utf-8", errors="ignore")
        ok = needle in haystack if check.get("case_sensitive", False) else needle.lower() in haystack.lower()
        return CheckResult(ctype, ok, f"text {'found' if ok else 'not found'} in {check['path']}")

    if ctype == "json_schema":
        target = _safe_resolve(ws, str(check["path"]))
        if not target.is_file():
            return CheckResult(ctype, False, f"{check['path']} missing")
        try:
            data = json.loads(target.read_text(encoding="utf-8"))
            schema = check.get("schema", {})
            jsonschema.validate(instance=data, schema=schema)
            return CheckResult(ctype, True, f"{check['path']} matches schema")
        except Exception as exc:
            return CheckResult(ctype, False, f"schema validation failed: {exc}")

    if ctype in ("xlsx_columns", "xlsx_sum"):
        import openpyxl

        target = _safe_resolve(ws, str(check["path"]))
        if not target.is_file():
            return CheckResult(ctype, False, f"{check['path']} missing")
        wb = openpyxl.load_workbook(target, data_only=True, read_only=True)
        try:
            sheet = wb[check["sheet"]] if check.get("sheet") else wb.active
            rows = list(sheet.iter_rows(values_only=True))
        finally:
            wb.close()
        if not rows:
            return CheckResult(ctype, False, "workbook sheet is empty")
        headers = [str(c).strip() if c is not None else "" for c in rows[0]]
        if ctype == "xlsx_columns":
            expected = int(check["count"])
            ok = len(headers) == expected
            return CheckResult(ctype, ok, f"columns={len(headers)} (expected {expected})")
        col_name = str(check["column"])
        if col_name not in headers:
            return CheckResult(ctype, False, f"column {col_name!r} not found in {headers}")
        idx = headers.index(col_name)
        total = 0.0
        for row in rows[1:]:
            if idx < len(row) and row[idx] is not None:
                total += float(row[idx])
        expected_sum = float(check["equals"])
        tol = float(check.get("tolerance", 0.01))
        ok = math.isclose(total, expected_sum, abs_tol=tol)
        return CheckResult(ctype, ok, f"sum({col_name})={total:.2f} (expected {expected_sum:.2f})")

    if ctype == "command_exit_code":
        expected_code = int(check.get("equals", 0))
        if "command" in check:
            cmd = check["command"]
            if not isinstance(cmd, list) or not all(isinstance(x, str) for x in cmd):
                return CheckResult(ctype, False, "command check requires argv list (never shell string)")
            proc = subprocess.run(cmd, cwd=ws, capture_output=True, text=True, timeout=30, check=False, env={"PATH": "/usr/bin:/bin"})
            ok = proc.returncode == expected_code
            return CheckResult(ctype, ok, f"exit_code={proc.returncode} (expected {expected_code})")
        ok = last_exit_code == expected_code
        return CheckResult(ctype, ok, f"exit_code={last_exit_code} (expected {expected_code})")

    if ctype == "llm_rubric":
        if llm_judge is None:
            return CheckResult(ctype, False, "llm_rubric skipped: no judge configured")
        rubric = str(check.get("rubric", ""))
        target = _safe_resolve(ws, str(check["path"])) if check.get("path") else None
        artifact_text = target.read_text(encoding="utf-8", errors="ignore")[:8000] if target and target.is_file() else ""
        ok, detail = llm_judge(rubric, artifact_text)
        return CheckResult(ctype, ok, detail)

    return CheckResult(ctype, False, f"unsupported check type: {ctype}")


def evaluate_all_checks(
    workspace: str | Path,
    checks: list[dict[str, Any]],
    *,
    last_exit_code: int | None = None,
    llm_judge: Callable[[str, str], tuple[bool, str]] | None = None,
) -> tuple[bool, float, list[CheckResult]]:
    results = [run_check(workspace, c, last_exit_code=last_exit_code, llm_judge=llm_judge) for c in checks]
    if not results:
        return False, 0.0, []
    passed_count = sum(1 for r in results if r.passed)
    return (passed_count == len(results), passed_count / len(results), results)
