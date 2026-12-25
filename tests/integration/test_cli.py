from pathlib import Path
from unittest.mock import patch

from apps.cli.skillhub_cli.main import main as cli_main
from services.crawler.safe_extract import compute_tree_hash


def test_cli_install_gates_and_hash_verification(tmp_path: Path) -> None:
    src = tmp_path / "good-skill"
    src.mkdir()
    (src / "SKILL.md").write_text("# Good skill\n", encoding="utf-8")
    good_hash = compute_tree_hash(src)
    lockfile = tmp_path / "lock.json"
    install_root = tmp_path / "installed"

    fake_green = {
        "id": "uuid-1",
        "name": "good-skill",
        "source": "github",
        "source_id": "org/good-skill",
        "version": {
            "commit_sha": "1111222233334444",
            "tree_hash": good_hash,
            "safety_grade": "green",
            "safety_score": 100,
            "permission_labels": ["reads_files"],
        },
    }
    fake_red = {
        "id": "uuid-2",
        "name": "bad-skill",
        "source": "github",
        "source_id": "org/bad-skill",
        "version": {
            "commit_sha": "9999888877776666",
            "tree_hash": "deadbeef",
            "safety_grade": "red",
            "safety_score": 12,
            "permission_labels": ["reads_env", "uses_network"],
        },
    }

    with patch("apps.cli.skillhub_cli.client.SkillHubClient.info", return_value=fake_red):
        assert cli_main(["install", "bad-skill", "--yes", "--dir", str(install_root), "--lockfile", str(lockfile)]) == 2

    with patch("apps.cli.skillhub_cli.client.SkillHubClient.info", return_value=fake_green):
        rc = cli_main([
            "install", "good-skill", "--yes",
            "--from-local", str(src),
            "--dir", str(install_root),
            "--lockfile", str(lockfile),
        ])
        assert rc == 0
        assert (install_root / "good-skill" / "SKILL.md").is_file()

        # Tamper with source -> hash mismatch MUST abort!
        (src / "SKILL.md").write_text("# Tampered!\n", encoding="utf-8")
        rc_tamper = cli_main([
            "install", "good-skill", "--yes",
            "--from-local", str(src),
            "--dir", str(install_root),
            "--lockfile", str(lockfile),
        ])
        assert rc_tamper == 3

        # Audit succeeds cleanly
        assert cli_main(["audit", "--lockfile", str(lockfile)]) == 0
