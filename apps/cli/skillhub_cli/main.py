"""SkillHub CLI implementing spec section 13.

Commands:
  skillhub search <query>
  skillhub info <skill-id-or-name>
  skillhub install <skill-id-or-name> [--allow-grade yellow] [--force] [--yes] [--from-local DIR]
  skillhub update
  skillhub audit
  skillhub scan <local-dir>
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
import tempfile
from pathlib import Path

from apps.cli.skillhub_cli.client import SkillHubClient
from apps.cli.skillhub_cli.lockfile import LOCKFILE_PATH, load_lockfile, record_install
from services.crawler.safe_extract import compute_tree_hash, safe_extract_tar
from services.scanner.rules_engine import scan_directory

GRADE_BADGE = {"green": "[GREEN]", "yellow": "[YELLOW]", "red": "[RED]"}


def _grade_allowed(grade: str | None, allow_grade: str, force: bool) -> tuple[bool, str]:
    g = (grade or "red").lower()
    if g == "green":
        return True, ""
    if g == "yellow":
        if allow_grade == "yellow" or force:
            return True, ""
        return False, "Skill grade is YELLOW. Re-run with --allow-grade yellow to proceed after reviewing findings."
    if force:
        return True, ""
    return False, "Blocked: skill grade is RED. Review findings before overriding with --force."


def _cmd_search(args: argparse.Namespace, client: SkillHubClient) -> int:
    data = client.search(args.query, min_safety=args.min_safety or "", area=args.area or "")
    items = data.get("items", [])
    if not items:
        print("No matching skills found.")
        return 0
    for item in items:
        ver = item.get("version") or {}
        grade = GRADE_BADGE.get(ver.get("safety_grade") or "", "[UNSCANNED]")
        score = ver.get("safety_score")
        perf = (ver.get("performance") or {}).get("overall")
        perf_str = f"perf={perf}%" if perf is not None else "perf=n/a"
        print(f"{grade:10s} {score if score is not None else '--':>3}/100  {item['name']:28s} {item['kind']:10s} {perf_str:10s} {item['source_id']}")
    return 0


def _cmd_info(args: argparse.Namespace, client: SkillHubClient) -> int:
    detail = client.info(args.skill)
    ver = detail.get("version") or {}
    print(f"{detail['name']} ({detail['kind']}) — {detail['source_id']}")
    print(f"License: {detail.get('license') or 'unknown'} | Pinned SHA: {ver.get('commit_sha')}")
    print(f"Safety: {GRADE_BADGE.get(ver.get('safety_grade') or '', '[?]')} {ver.get('safety_score')}/100")
    perms = ver.get("permission_labels") or []
    print(f"Permissions: {', '.join(perms) if perms else 'none detected'}")
    if ver.get("summary"):
        print(f"Summary: {ver['summary']}")
    areas = (ver.get("performance") or {}).get("areas") or {}
    if areas:
        print("Performance by area:")
        for area, info in areas.items():
            print(f"  - {area}: pass={info['pass_rate']*100:.0f}% (baseline={info['baseline_rate']*100:.0f}%, lift=+{info['lift']*100:.0f}%, conf={info['confidence']})")
        print(f"  Tested with: {(ver.get('performance') or {}).get('tested_with')}")
    findings = detail.get("findings") or []
    if findings:
        print(f"Findings ({len(findings)}):")
        for f in findings[:10]:
            print(f"  [{f['severity'].upper()}] {f['rule_id']} ({f['file_path']}:{f['line']}) — {f['message']}")
    return 0


def _cmd_install(args: argparse.Namespace, client: SkillHubClient) -> int:
    detail = client.info(args.skill)
    ver = detail.get("version") or {}
    grade = ver.get("safety_grade")
    score = ver.get("safety_score")
    pinned_sha = ver.get("commit_sha")
    expected_hash = ver.get("tree_hash")

    print(f"Skill: {detail['name']} ({detail['source_id']})")
    print(f"Safety: {GRADE_BADGE.get(grade or '', '[?]')} {score}/100")
    print(f"Permissions: {', '.join(ver.get('permission_labels') or []) or 'none detected'}")
    print(f"Pinned SHA: {pinned_sha}")

    allowed, reason = _grade_allowed(grade, args.allow_grade, args.force)
    if not allowed:
        print(reason, file=sys.stderr)
        return 2

    if not args.yes:
        reply = input("Proceed with pinned, hash-verified install? [y/N]: ").strip().lower()
        if reply not in ("y", "yes"):
            print("Install cancelled.")
            return 1

    target_dir = Path(args.dir) / detail["name"]
    if target_dir.exists():
        shutil.rmtree(target_dir)

    if args.from_local:
        src_dir = Path(args.from_local).resolve()
        if not src_dir.is_dir():
            print(f"Local source directory not found: {src_dir}", file=sys.stderr)
            return 1
        actual_hash = compute_tree_hash(src_dir)
        if expected_hash and actual_hash != expected_hash:
            print(f"ABORT: tree_hash mismatch! expected={expected_hash}, got={actual_hash}", file=sys.stderr)
            return 3
        shutil.copytree(src_dir, target_dir)
    else:
        if detail["source"] != "github":
            print(f"Direct download for source '{detail['source']}' is not yet supported. Use --from-local after fetching.", file=sys.stderr)
            return 1
        tar_bytes = client.download_github_tarball(detail["source_id"], pinned_sha)
        with tempfile.TemporaryDirectory(prefix="skillhub-install-") as tmp:
            extracted = safe_extract_tar(tar_bytes, tmp, strip_top_dir=True)
            if expected_hash and extracted.tree_hash != expected_hash:
                print(f"ABORT: tree_hash mismatch! expected={expected_hash}, got={extracted.tree_hash}", file=sys.stderr)
                return 3
            shutil.copytree(tmp, target_dir)
        actual_hash = extracted.tree_hash

    record_install(
        skill_id=detail["id"],
        name=detail["name"],
        source=detail["source"],
        source_id=detail["source_id"],
        pinned_sha=pinned_sha,
        tree_hash=actual_hash,
        safety_grade=grade,
        safety_score=score,
        install_dir=str(target_dir),
        lock_path=Path(args.lockfile),
    )
    print(f"Installed {detail['name']}@{pinned_sha[:12]} to {target_dir} (tree_hash verified).")
    return 0


def _cmd_audit(args: argparse.Namespace, client: SkillHubClient) -> int:
    lock = load_lockfile(Path(args.lockfile))
    skills = lock.get("skills", {})
    if not skills:
        print("No installed skills recorded in lockfile.")
        return 0
    exit_code = 0
    for name, entry in skills.items():
        latest = client.info(entry["skill_id"])
        ver = latest.get("version") or {}
        latest_grade = ver.get("safety_grade")
        latest_sha = ver.get("commit_sha")
        installed_grade = entry.get("safety_grade")
        status = "OK"
        if latest_grade == "red":
            status = "ALERT:RED"
            exit_code = 2
        elif installed_grade == "green" and latest_grade == "yellow":
            status = "REGRESSION:YELLOW"
            exit_code = max(exit_code, 1)
        elif latest_sha != entry.get("pinned_sha"):
            status = "UPDATE_AVAILABLE"
        print(f"{status:18s} {name:26s} installed={installed_grade}/{str(entry.get('pinned_sha',''))[:8]} latest={latest_grade}/{str(latest_sha or '')[:8]}")
    return exit_code


def _cmd_update(args: argparse.Namespace, client: SkillHubClient) -> int:
    return _cmd_audit(args, client)


def _cmd_scan(args: argparse.Namespace) -> int:
    res = scan_directory(args.path)
    print(json.dumps(res.to_dict(), indent=2))
    return 2 if res.safety_grade == "red" else 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="skillhub", description="SkillHub CLI — safe, pinned installs for AI agent skills")
    parser.add_argument("--api-url", default=None, help="Override SKILLHUB_API_URL")
    sub = parser.add_subparsers(dest="command", required=True)

    p_search = sub.add_parser("search", help="Search indexed skills and MCP servers")
    p_search.add_argument("query", nargs="?", default="")
    p_search.add_argument("--min-safety", choices=["green", "yellow", "red"], default="")
    p_search.add_argument("--area", default="")

    p_info = sub.add_parser("info", help="Show full safety & performance report")
    p_info.add_argument("skill")

    p_inst = sub.add_parser("install", help="Install a skill pinned to its scanned commit SHA")
    p_inst.add_argument("skill")
    p_inst.add_argument("--allow-grade", choices=["green", "yellow"], default="green")
    p_inst.add_argument("--force", action="store_true", help="Override safety grade block")
    p_inst.add_argument("--yes", "-y", action="store_true", help="Skip confirmation prompt")
    p_inst.add_argument("--dir", default=".skillhub/skills", help="Target install directory")
    p_inst.add_argument("--lockfile", default=str(LOCKFILE_PATH))
    p_inst.add_argument("--from-local", default=None, help="Install from a local directory while verifying registry tree_hash")

    p_audit = sub.add_parser("audit", help="Compare installed skills against current registry grades")
    p_audit.add_argument("--lockfile", default=str(LOCKFILE_PATH))

    p_update = sub.add_parser("update", help="Check installed skills for newer scanned SHAs")
    p_update.add_argument("--lockfile", default=str(LOCKFILE_PATH))

    p_scan = sub.add_parser("scan", help="Run the local static safety scanner on a directory")
    p_scan.add_argument("path")

    args = parser.parse_args(argv)
    if args.command == "scan":
        return _cmd_scan(args)

    client = SkillHubClient(base_url=args.api_url)
    if args.command == "search":
        return _cmd_search(args, client)
    if args.command == "info":
        return _cmd_info(args, client)
    if args.command == "install":
        return _cmd_install(args, client)
    if args.command == "audit":
        return _cmd_audit(args, client)
    if args.command == "update":
        return _cmd_update(args, client)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
