import io
import tarfile
import zipfile
from pathlib import Path

import pytest

from services.crawler.safe_extract import (
    UnsafeArchiveError,
    compute_tree_hash,
    safe_extract_tar,
    safe_extract_zip,
)


def _make_zip(entries: list[tuple[str, bytes, int | None]]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name, content, mode in entries:
            info = zipfile.ZipInfo(name)
            if mode is not None:
                info.external_attr = mode << 16
            zf.writestr(info, content, compress_type=zipfile.ZIP_DEFLATED)
    return buf.getvalue()


def test_safe_extract_zip_rejects_traversal(tmp_path: Path) -> None:
    data = _make_zip([("repo-sha/../evil.txt", b"boom", None)])
    with pytest.raises(UnsafeArchiveError):
        safe_extract_zip(data, tmp_path / "out", strip_top_dir=True)


def test_safe_extract_zip_rejects_absolute_and_drive_paths(tmp_path: Path) -> None:
    with pytest.raises(UnsafeArchiveError):
        safe_extract_zip(_make_zip([("/etc/passwd", b"x", None)]), tmp_path / "out1", strip_top_dir=False)
    with pytest.raises(UnsafeArchiveError):
        safe_extract_zip(_make_zip([("C:/Windows/win.ini", b"x", None)]), tmp_path / "out2", strip_top_dir=False)


def test_safe_extract_zip_skips_symlinks_and_hashes_deterministically(tmp_path: Path) -> None:
    data = _make_zip(
        [
            ("repo-sha/SKILL.md", b"# Hello\n", 0o100644),
            ("repo-sha/link", b"/etc/passwd", 0o120777),
        ]
    )
    out = tmp_path / "out"
    res = safe_extract_zip(data, out, strip_top_dir=True)
    assert res.file_count == 1
    assert res.skipped_symlinks == 1
    assert (out / "SKILL.md").is_file()
    assert not (out / "link").exists()
    assert res.tree_hash == compute_tree_hash(out)


def test_safe_extract_zip_rejects_zip_bomb(tmp_path: Path) -> None:
    big = b"A" * (1024 * 1024)
    data = _make_zip([("repo-sha/bomb.txt", big, None)])
    with pytest.raises(UnsafeArchiveError):
        safe_extract_zip(data, tmp_path / "bomb", max_expansion_ratio=20.0)


def test_safe_extract_tar_skips_symlink(tmp_path: Path) -> None:
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tf:
        body = b"print('ok')\n"
        ti = tarfile.TarInfo("repo-sha/tool.py")
        ti.size = len(body)
        tf.addfile(ti, io.BytesIO(body))

        sym = tarfile.TarInfo("repo-sha/escape")
        sym.type = tarfile.SYMTYPE
        sym.linkname = "/etc/shadow"
        tf.addfile(sym)

    out = tmp_path / "tarout"
    res = safe_extract_tar(buf.getvalue(), out, strip_top_dir=True)
    assert res.file_count == 1
    assert res.skipped_symlinks == 1
    assert not (out / "escape").exists()
