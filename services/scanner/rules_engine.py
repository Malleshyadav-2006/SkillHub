"""Pure-Python rules engine executing the Semgrep-compatible YAML rules in rules/.

Runs completely offline with zero execution of untrusted code. All matched snippets
are passed through secret redaction before being returned as Finding objects.
"""

from __future__ import annotations

import math
import re
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

from services.common.redaction import redact_secrets
from services.scanner.models import PERMISSION_KEYS, Finding, ScanResult, Severity
from services.scanner.scoring import compute_safety_score, load_ruleset_config

DEFAULT_RULES_DIR = Path(__file__).resolve().parents[2] / "rules"
MAX_TEXT_FILE_BYTES = 2 * 1024 * 1024  # 2 MiB per scanned file
SKIP_DIRS = {".git", "node_modules", "__pycache__", ".venv", "venv", ".next", "dist", "build"}
NON_PROD_DIRS = {
    "tests", "test", "__tests__", "spec", "specs", "fixtures", "fixture",
    "docs", "doc", "examples", "example", "mocks", "__mocks__", "benchmarks",
    "e2e", "cypress", "storybook", ".github",
}
TEST_ONLY_DIRS = {
    "tests", "test", "__tests__", "spec", "specs", "fixtures", "fixture",
    "mocks", "__mocks__", "benchmarks", "e2e", "cypress", "storybook",
}
DOC_EXTENSIONS = {".md", ".markdown", ".txt", ".rst"}
TEXT_EXTENSIONS = {
    ".py", ".js", ".ts", ".jsx", ".tsx", ".mjs", ".cjs",
    ".sh", ".bash", ".zsh", ".ps1", ".bat", ".cmd",
    ".md", ".markdown", ".txt", ".json", ".yaml", ".yml", ".toml", ".ini", ".cfg",
    ".go", ".rs", ".rb", ".php", ".java", ".sql", ".env",
}

_PERM_FILE_READ = re.compile(r"\b(open\s*\(|read_text\s*\(|read_bytes\s*\(|readFile(?:Sync)?\s*\(|fs\.read|csv\.DictReader|Path\([^)]*\)\.read)")
_PERM_FILE_WRITE = re.compile(r"\b(write_text\s*\(|write_bytes\s*\(|writeFile(?:Sync)?\s*\(|fs\.write|open\([^)]*['\"][wa]\+?['\"]|>>\s*\S+)")
_PERM_NET = re.compile(r"\b(requests\.|httpx\.|urllib\.request|aiohttp|fetch\s*\(|axios\.|http\.request|https\.request|WebSocket)")
_PERM_CMD = re.compile(r"\b(subprocess\.|os\.system\s*\(|os\.popen\s*\(|child_process|execSync\s*\(|spawnSync\s*\()")
_PERM_ENV = re.compile(r"\b(os\.environ|os\.getenv|process\.env|load_dotenv|dotenv)")
_PERM_INSTALL = re.compile(r"(?i)\b(pip3?\s+install|npm\s+install|pnpm\s+add|yarn\s+add|cargo\s+install)")
_CODE_COMMENT_LINE = re.compile(r"^\s*(?://|/\*|\*(?:\s|$)|#(?!\s*!))")
_TEST_FILE_RE = re.compile(r"(?:^test[-_]|[-_]test\.|\.test\.|\.spec\.|^verify[-_]|[-_]verify\.|^bench(?:mark)?[-_])", re.I)
_NEGATION_LINE_RE = re.compile(r"(?i)\b(never\s+(?!mind\b)|do\s+not|don['’]t|must\s+not|should\s+not|avoid|prevent|forbid|refuse|block|reject|bad\s+example|anti[- ]pattern)\b")


@dataclass(slots=True)
class CompiledRule:
    rule_id: str
    category: str
    severity: Severity
    message: str
    permissions: list[str]
    regex: re.Pattern[str]
    multiline_dotall: bool


def _normalize_severity(raw: str, meta: dict[str, Any]) -> Severity:
    candidate = str(meta.get("score_severity") or raw or "info").lower()
    mapping = {
        "error": "high",
        "warning": "medium",
        "info": "info",
        "low": "low",
        "medium": "medium",
        "high": "high",
        "critical": "critical",
    }
    val = mapping.get(candidate, "info")
    return val  # type: ignore[return-value]


def load_rules(rules_dir: Path | None = None) -> list[CompiledRule]:
    root = rules_dir or DEFAULT_RULES_DIR
    compiled: list[CompiledRule] = []
    for yml_path in sorted(root.rglob("*.yml")):
        with yml_path.open("r", encoding="utf-8") as fh:
            doc = yaml.safe_load(fh) or {}
        for item in doc.get("rules", []):
            pattern = item.get("pattern-regex")
            if not pattern:
                continue
            meta = item.get("metadata") or {}
            is_dotall = "(?s)" in pattern or "(?is)" in pattern or "(?si)" in pattern
            compiled.append(
                CompiledRule(
                    rule_id=str(item["id"]),
                    category=str(meta.get("category", "general")),
                    severity=_normalize_severity(str(item.get("severity", "INFO")), meta),
                    message=str(item.get("message", "Flagged by static rule.")),
                    permissions=[str(p) for p in meta.get("permissions", [])],
                    regex=re.compile(pattern),
                    multiline_dotall=is_dotall,
                )
            )
    return compiled


def _shannon_entropy(data: str) -> float:
    if not data:
        return 0.0
    counts = Counter(data)
    length = len(data)
    return -sum((c / length) * math.log2(c / length) for c in counts.values())


def _is_candidate_file(path: Path) -> bool:
    name_lower = path.name.lower()
    if name_lower in {"dockerfile", "makefile", "skill.md", ".env", ".env.example"}:
        return True
    return path.suffix.lower() in TEXT_EXTENSIONS


def _infer_permissions(content: str, existing: dict[str, bool]) -> None:
    if _PERM_FILE_READ.search(content):
        existing["reads_files"] = True
    if _PERM_FILE_WRITE.search(content):
        existing["writes_files"] = True
    if _PERM_NET.search(content):
        existing["uses_network"] = True
    if _PERM_CMD.search(content):
        existing["runs_commands"] = True
    if _PERM_ENV.search(content):
        existing["reads_env"] = True
    if _PERM_INSTALL.search(content):
        existing["installs_packages"] = True


def _check_obfuscation(rel_path: str, content: str) -> list[Finding]:
    """Flag unusually minified or packed readable source files."""
    findings: list[Finding] = []
    if rel_path.endswith((".min.js", ".min.css", ".json", ".lock", ".yaml", ".yml", ".md")):
        return findings
    for idx, line in enumerate(content.splitlines(), start=1):
        if len(line) > 1200 and _shannon_entropy(line[:1200]) > 4.6:
            findings.append(
                Finding(
                    rule_id="obfuscation.long-high-entropy-line",
                    category="obfuscation",
                    severity="medium",
                    file_path=rel_path,
                    line=idx,
                    snippet_redacted=redact_secrets(line[:160]),
                    message="Flagged long high-entropy line that may indicate packed or obfuscated code.",
                )
            )
            break
    return findings


def _check_declared_vs_detected(declared_tools: list[str] | None, permissions: dict[str, bool]) -> list[str]:
    if not declared_tools:
        return []
    declared_lower = {t.lower() for t in declared_tools}
    mismatches: list[str] = []
    if permissions.get("runs_commands") and not any(t in declared_lower for t in ("bash", "shell", "command", "exec", "terminal")):
        mismatches.append("Detects command execution, but manifest does not declare a shell/command tool.")
    if permissions.get("uses_network") and not any(t in declared_lower for t in ("http", "fetch", "network", "web", "browser", "curl")):
        mismatches.append("Detects outbound network calls, but manifest does not declare a network/web tool.")
    if permissions.get("reads_env"):
        mismatches.append("Reads environment variables or .env files.")
    return mismatches


def scan_directory(
    target_dir: str | Path,
    *,
    rules_dir: Path | None = None,
    ruleset_path: Path | None = None,
    declared_tools: list[str] | None = None,
    scanner_version: str | None = None,
    ruleset_version: str | None = None,
) -> ScanResult:
    """Statically scan every readable text file in target_dir without executing anything."""
    root = Path(target_dir).resolve()
    cfg = load_ruleset_config(ruleset_path)
    rules = load_rules(rules_dir)

    findings: list[Finding] = []
    permissions: dict[str, bool] = {k: False for k in PERMISSION_KEYS}
    files_scanned = 0
    bytes_scanned = 0
    seen_hits: set[tuple[str, str, int]] = set()

    for path in sorted(root.rglob("*")):
        rel_parts = path.relative_to(root).parts
        if any(part in SKIP_DIRS for part in rel_parts):
            continue
        if not path.is_file() or path.is_symlink():
            continue
        if not _is_candidate_file(path):
            continue
        name_lower = path.name.lower()
        is_skill_md = name_lower == "skill.md"
        is_doc_file = (not is_skill_md) and path.suffix.lower() in DOC_EXTENSIONS
        is_test_script = (not is_skill_md) and bool(_TEST_FILE_RE.search(name_lower))
        is_test_dir = (not is_skill_md) and any(p.lower() in TEST_ONLY_DIRS for p in rel_parts[:-1])
        is_non_prod = (not is_skill_md) and any(p.lower() in NON_PROD_DIRS for p in rel_parts[:-1])
        try:
            size = path.stat().st_size
            if size > MAX_TEXT_FILE_BYTES:
                continue
            raw_bytes = path.read_bytes()
        except OSError:
            continue
        if b"\x00" in raw_bytes[:4096]:
            continue
        content = raw_bytes.decode("utf-8", errors="ignore")
        rel_path = path.relative_to(root).as_posix()
        files_scanned += 1
        bytes_scanned += len(raw_bytes)

        # Infer permissions from production code and SKILL.md only (avoid test/doc noise)
        if not is_doc_file and not is_non_prod:
            _infer_permissions(content, permissions)

        for rule in rules:
            # Skip agent prompt rules inside test/benchmark dirs & test scripts,
            # while STILL catching prompt injection inside docs/ and SKILL.md!
            if (is_test_dir or is_test_script) and rule.category == "agent_specific":
                continue
            # In non-SKILL.md docs and test/example dirs, run only agent prompt-safety rules
            if (is_doc_file or is_non_prod) and rule.category != "agent_specific":
                continue
            # Avoid false positives on English "an eval (prompt tuning)" inside SKILL.md prose
            if is_skill_md and rule.rule_id == "exec.dynamic-eval-exec":
                continue
            if rule.multiline_dotall:
                match = rule.regex.search(content)
                if match:
                    line_no = content.count("\n", 0, match.start()) + 1
                    hit_key = (rule.rule_id, rel_path, line_no)
                    if hit_key not in seen_hits:
                        seen_hits.add(hit_key)
                        findings.append(
                            Finding(
                                rule_id=rule.rule_id,
                                category=rule.category,
                                severity=rule.severity,
                                file_path=rel_path,
                                line=line_no,
                                snippet_redacted=redact_secrets(match.group(0)),
                                message=rule.message,
                            )
                        )
                        for perm in rule.permissions:
                            if perm in permissions:
                                permissions[perm] = True
            else:
                for line_no, line in enumerate(content.splitlines(), start=1):
                    # Skip pure code comments except for hardcoded leaked secrets
                    if (not is_skill_md) and (not is_doc_file) and rule.rule_id != "secrets.hardcoded-api-key" and _CODE_COMMENT_LINE.match(line):
                        continue
                    match = rule.regex.search(line)
                    if match:
                        # Skip defensive/negation guidance lines only when negation precedes the matched phrase
                        if rule.category == "agent_specific" and rule.rule_id != "agent.hide-actions-from-user":
                            neg = _NEGATION_LINE_RE.search(line)
                            if neg and neg.start() <= match.start():
                                continue
                        hit_key = (rule.rule_id, rel_path, line_no)
                        if hit_key in seen_hits:
                            continue
                        seen_hits.add(hit_key)
                        findings.append(
                            Finding(
                                rule_id=rule.rule_id,
                                category=rule.category,
                                severity=rule.severity,
                                file_path=rel_path,
                                line=line_no,
                                snippet_redacted=redact_secrets(line),
                                message=rule.message,
                            )
                        )
                        for perm in rule.permissions:
                            if perm in permissions:
                                permissions[perm] = True

        if not is_doc_file and not is_non_prod:
            findings.extend(_check_obfuscation(rel_path, content))

    mismatches = _check_declared_vs_detected(declared_tools, permissions)
    score, grade = compute_safety_score(findings, cfg)

    return ScanResult(
        scanner_version=scanner_version or str(cfg.get("scanner_version", "1.0.0")),
        ruleset_version=ruleset_version or str(cfg.get("ruleset_version", "1.0.0")),
        safety_score=score,
        safety_grade=grade,
        permissions=permissions,
        findings=findings,
        files_scanned=files_scanned,
        bytes_scanned=bytes_scanned,
        declared_vs_detected_mismatch=mismatches,
        engine="native",
    )
