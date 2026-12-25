"""Typed data models for static safety scan outputs."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Literal

Severity = Literal["info", "low", "medium", "high", "critical"]
Grade = Literal["green", "yellow", "red"]

PERMISSION_KEYS: tuple[str, ...] = (
    "reads_files",
    "writes_files",
    "runs_commands",
    "uses_network",
    "reads_env",
    "installs_packages",
)


@dataclass(slots=True)
class Finding:
    rule_id: str
    category: str
    severity: Severity
    file_path: str
    line: int
    snippet_redacted: str
    message: str

    def to_dict(self) -> dict[str, object]:
        return asdict(self)


PermissionMap = dict[str, bool]


@dataclass(slots=True)
class ScanResult:
    scanner_version: str
    ruleset_version: str
    safety_score: int
    safety_grade: Grade
    permissions: PermissionMap
    findings: list[Finding] = field(default_factory=list)
    files_scanned: int = 0
    bytes_scanned: int = 0
    declared_vs_detected_mismatch: list[str] = field(default_factory=list)
    engine: str = "native"

    def permission_labels(self) -> list[str]:
        return [k for k in PERMISSION_KEYS if self.permissions.get(k)]

    def to_dict(self) -> dict[str, object]:
        return {
            "scanner_version": self.scanner_version,
            "ruleset_version": self.ruleset_version,
            "safety_score": self.safety_score,
            "safety_grade": self.safety_grade,
            "permissions": self.permissions,
            "permission_labels": self.permission_labels(),
            "findings": [f.to_dict() for f in self.findings],
            "files_scanned": self.files_scanned,
            "bytes_scanned": self.bytes_scanned,
            "declared_vs_detected_mismatch": self.declared_vs_detected_mismatch,
            "engine": self.engine,
        }
