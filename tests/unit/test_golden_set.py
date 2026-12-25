from pathlib import Path

from services.scanner.cli import verify_golden_set


def test_golden_set_ci_gate() -> None:
    golden_dir = Path(__file__).resolve().parents[2] / "golden"
    ok, errors = verify_golden_set(golden_dir)
    assert ok, "Golden set failed:\n" + "\n".join(errors)
