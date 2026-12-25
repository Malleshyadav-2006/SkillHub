"""Metadata parser for SKILL.md frontmatter, package.json, pyproject.toml, and LICENSE."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path

import yaml

try:
    import tomllib  # Python 3.11+
except ImportError:  # pragma: no cover
    tomllib = None  # type: ignore[assignment]

_FRONTMATTER_RE = re.compile(r"^---\s*\r?\n(.*?)\r?\n---\s*(?:\r?\n|$)", re.DOTALL)


@dataclass(slots=True)
class SkillMetadata:
    name: str
    description: str | None = None
    license: str | None = None
    declared_tools: list[str] = field(default_factory=list)
    kind: str = "skill"
    has_skill_md: bool = False
    has_author_tests: bool = False


def parse_skill_metadata(root_dir: str | Path, fallback_name: str = "unnamed-skill") -> SkillMetadata:
    root = Path(root_dir).resolve()
    meta = SkillMetadata(name=fallback_name)

    skill_md = root / "SKILL.md"
    if not skill_md.is_file():
        candidates = list(root.glob("**/SKILL.md"))
        skill_md = candidates[0] if candidates else skill_md

    if skill_md.is_file():
        meta.has_skill_md = True
        raw = skill_md.read_text(encoding="utf-8", errors="ignore")
        match = _FRONTMATTER_RE.match(raw)
        if match:
            try:
                front = yaml.safe_load(match.group(1)) or {}
                if isinstance(front, dict):
                    if front.get("name"):
                        meta.name = str(front["name"]).strip()
                    if front.get("description"):
                        meta.description = str(front["description"]).strip()
                    if front.get("license"):
                        meta.license = str(front["license"]).strip()
                    tools = front.get("tools") or front.get("allowed-tools") or []
                    if isinstance(tools, list):
                        meta.declared_tools = [str(t).strip() for t in tools if str(t).strip()]
                    elif isinstance(tools, str):
                        meta.declared_tools = [t.strip() for t in tools.split(",") if t.strip()]
            except yaml.YAMLError:
                pass

    pkg_json = root / "package.json"
    if pkg_json.is_file():
        try:
            pkg = json.loads(pkg_json.read_text(encoding="utf-8", errors="ignore"))
            if isinstance(pkg, dict):
                if meta.name == fallback_name and pkg.get("name"):
                    meta.name = str(pkg["name"])
                if not meta.description and pkg.get("description"):
                    meta.description = str(pkg["description"])
                if not meta.license and pkg.get("license"):
                    meta.license = str(pkg["license"])
                deps = {**(pkg.get("dependencies") or {}), **(pkg.get("devDependencies") or {})}
                if "@modelcontextprotocol/sdk" in deps or "mcp" in str(pkg.get("keywords", [])).lower():
                    meta.kind = "mcp_server"
        except json.JSONDecodeError:
            pass

    pyproject = root / "pyproject.toml"
    if pyproject.is_file() and tomllib is not None:
        try:
            py_data = tomllib.loads(pyproject.read_text(encoding="utf-8", errors="ignore"))
            project = py_data.get("project") or {}
            if meta.name == fallback_name and project.get("name"):
                meta.name = str(project["name"])
            if not meta.description and project.get("description"):
                meta.description = str(project["description"])
            if not meta.license and isinstance(project.get("license"), dict):
                meta.license = str(project["license"].get("text", "") or "") or None
            deps = " ".join(str(d) for d in project.get("dependencies", []))
            if "mcp" in deps.lower():
                meta.kind = "mcp_server"
        except Exception:
            pass

    meta.has_author_tests = (root / "skillhub-tests.yaml").is_file()
    return meta
