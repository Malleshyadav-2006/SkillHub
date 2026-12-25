"""CLI entrypoint for scanning a directory and checking the golden CI gate."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from services.scanner.rules_engine import scan_directory


def verify_golden_set(golden_dir: Path) -> tuple[bool, list[str]]:
    manifest_path = golden_dir / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    root = golden_dir.parent
    errors: list[str] = []

    for entry in manifest["fixtures"]:
        fixture_path = root / entry["path"]
        result = scan_directory(fixture_path)
        hit_rules = {f.rule_id for f in result.findings}

        if result.safety_grade != entry["expected_grade"]:
            errors.append(
                f"{entry['path']}: expected grade={entry['expected_grade']}, got {result.safety_grade} (score={result.safety_score}, rules={sorted(hit_rules)})"
            )
        if not (entry["min_score"] <= result.safety_score <= entry["max_score"]):
            errors.append(
                f"{entry['path']}: score {result.safety_score} outside [{entry['min_score']}, {entry['max_score']}]"
            )
        for req in entry.get("required_rules", []):
            if req not in hit_rules:
                errors.append(f"{entry['path']}: missing required rule {req} (got {sorted(hit_rules)})")
        for forb in entry.get("forbidden_rules", []):
            if forb in hit_rules:
                errors.append(f"{entry['path']}: triggered forbidden rule {forb}")

    return (len(errors) == 0, errors)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="SkillHub static safety scanner")
    parser.add_argument("path", nargs="?", help="Directory to scan")
    parser.add_argument("--verify-golden", action="store_true", help="Run golden set CI gate")
    parser.add_argument("--golden-dir", default="golden", help="Path to golden fixture folder")
    args = parser.parse_args(argv)

    if args.verify_golden:
        ok, errors = verify_golden_set(Path(args.golden_dir))
        if ok:
            print("Golden set verification PASSED.")
            return 0
        for err in errors:
            print(f"FAIL: {err}", file=sys.stderr)
        return 1

    if not args.path:
        parser.error("Provide a directory path or --verify-golden")

    result = scan_directory(args.path)
    print(json.dumps(result.to_dict(), indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
