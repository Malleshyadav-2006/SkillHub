"""Safe archive extraction and canonical tree hashing (spec section 9).

Defends against:
  - Zip / tar bombs (archive size, file count, total extracted bytes, expansion ratio)
  - Path traversal (`..`), absolute paths, Windows drive prefixes, backslash tricks
  - Symlinks, hardlinks, FIFOs, and device files
"""

from __future__ import annotations

import hashlib
import io
import os
import tarfile
import zipfile
from dataclasses import dataclass
from pathlib import Path, PurePosixPath

DEFAULT_MAX_ARCHIVE_BYTES = 25 * 1024 * 1024       # 25 MiB compressed
DEFAULT_MAX_EXTRACTED_BYTES = 100 * 1024 * 1024    # 100 MiB uncompressed
DEFAULT_MAX_FILES = 1500
DEFAULT_MAX_EXPANSION_RATIO = 50.0
SKIP_TREE_DIRS = {".git", "__pycache__", ".venv", "node_modules"}


class UnsafeArchiveError(ValueError):
    """Raised when an archive violates extraction safety limits or contains dangerous paths."""


@dataclass(slots=True)
class ExtractResult:
    file_count: int
    total_bytes: int
    tree_hash: str
    skipped_symlinks: int = 0


def _validate_member_path(raw_name: str, strip_prefix: bool = False) -> PurePosixPath | None:
    normalized = raw_name.replace("\\", "/")
    if not normalized or normalized.startswith("/") or "\x00" in normalized:
        raise UnsafeArchiveError(f"Unsafe archive entry path rejected: {raw_name!r}")
    # Reject Windows drive letters like C:/foo
    if len(normalized) >= 2 and normalized[1] == ":" and normalized[0].isalpha():
        raise UnsafeArchiveError(f"Drive-prefixed archive entry rejected: {raw_name!r}")

    parts = [p for p in normalized.split("/") if p not in ("", ".")]
    if any(p == ".." for p in parts):
        raise UnsafeArchiveError(f"Path traversal entry rejected: {raw_name!r}")
    if strip_prefix:
        parts = parts[1:]
    if not parts:
        return None
    return PurePosixPath(*parts)


def compute_tree_hash(root_dir: str | Path) -> str:
    """Compute a deterministic SHA-256 digest of the canonical sorted file tree."""
    root = Path(root_dir).resolve()
    entries: list[tuple[str, str]] = []
    for path in root.rglob("*"):
        rel = path.relative_to(root)
        if any(part in SKIP_TREE_DIRS for part in rel.parts):
            continue
        if path.is_symlink() or not path.is_file():
            continue
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        entries.append((rel.as_posix(), digest))
    entries.sort(key=lambda pair: pair[0])
    hasher = hashlib.sha256()
    for rel_path, file_digest in entries:
        hasher.update(rel_path.encode("utf-8"))
        hasher.update(b"\x00")
        hasher.update(file_digest.encode("ascii"))
        hasher.update(b"\n")
    return hasher.hexdigest()


def safe_extract_zip(
    data: bytes,
    dest_dir: str | Path,
    *,
    max_archive_bytes: int = DEFAULT_MAX_ARCHIVE_BYTES,
    max_extracted_bytes: int = DEFAULT_MAX_EXTRACTED_BYTES,
    max_files: int = DEFAULT_MAX_FILES,
    max_expansion_ratio: float = DEFAULT_MAX_EXPANSION_RATIO,
    strip_top_dir: bool = True,
) -> ExtractResult:
    if len(data) > max_archive_bytes:
        raise UnsafeArchiveError(f"Archive exceeds max size ({len(data)} > {max_archive_bytes})")

    dest = Path(dest_dir).resolve()
    dest.mkdir(parents=True, exist_ok=True)
    file_count = 0
    total_bytes = 0
    skipped_symlinks = 0

    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        infos = zf.infolist()
        if len(infos) > max_files * 2:
            raise UnsafeArchiveError(f"Too many archive entries ({len(infos)})")

        for info in infos:
            # Check Unix symlink mode bits (0o120000)
            unix_mode = info.external_attr >> 16
            if (unix_mode & 0o170000) == 0o120000:
                skipped_symlinks += 1
                continue
            if info.is_dir():
                continue

            rel_posix = _validate_member_path(info.filename, strip_prefix=strip_top_dir)
            if rel_posix is None:
                continue

            file_count += 1
            if file_count > max_files:
                raise UnsafeArchiveError(f"Extracted file count exceeds limit ({max_files})")

            if info.compress_size > 0 and (info.file_size / info.compress_size) > max_expansion_ratio:
                raise UnsafeArchiveError(
                    f"Potential zip bomb detected for {info.filename!r} (ratio > {max_expansion_ratio})"
                )

            out_path = (dest / Path(*rel_posix.parts)).resolve()
            if not out_path.is_relative_to(dest):
                raise UnsafeArchiveError(f"Extracted path escapes destination: {info.filename!r}")
            out_path.parent.mkdir(parents=True, exist_ok=True)

            with zf.open(info, "r") as src, out_path.open("wb") as dst:
                while chunk := src.read(65536):
                    total_bytes += len(chunk)
                    if total_bytes > max_extracted_bytes:
                        raise UnsafeArchiveError(
                            f"Total extracted bytes exceed limit ({max_extracted_bytes})"
                        )
                    dst.write(chunk)

    return ExtractResult(
        file_count=file_count,
        total_bytes=total_bytes,
        tree_hash=compute_tree_hash(dest),
        skipped_symlinks=skipped_symlinks,
    )


def safe_extract_tar(
    data: bytes,
    dest_dir: str | Path,
    *,
    max_archive_bytes: int = DEFAULT_MAX_ARCHIVE_BYTES,
    max_extracted_bytes: int = DEFAULT_MAX_EXTRACTED_BYTES,
    max_files: int = DEFAULT_MAX_FILES,
    strip_top_dir: bool = True,
) -> ExtractResult:
    if len(data) > max_archive_bytes:
        raise UnsafeArchiveError(f"Archive exceeds max size ({len(data)} > {max_archive_bytes})")

    dest = Path(dest_dir).resolve()
    dest.mkdir(parents=True, exist_ok=True)
    file_count = 0
    total_bytes = 0
    skipped_symlinks = 0

    with tarfile.open(fileobj=io.BytesIO(data), mode="r:*") as tf:
        for member in tf.getmembers():
            if member.issym() or member.islnk():
                skipped_symlinks += 1
                continue
            if member.isdev() or member.isfifo() or member.ischr() or member.isblk():
                raise UnsafeArchiveError(f"Special device/FIFO entry rejected: {member.name!r}")
            if not member.isfile():
                continue

            rel_posix = _validate_member_path(member.name, strip_prefix=strip_top_dir)
            if rel_posix is None:
                continue

            file_count += 1
            if file_count > max_files:
                raise UnsafeArchiveError(f"Extracted file count exceeds limit ({max_files})")

            out_path = (dest / Path(*rel_posix.parts)).resolve()
            if not out_path.is_relative_to(dest):
                raise UnsafeArchiveError(f"Extracted path escapes destination: {member.name!r}")
            out_path.parent.mkdir(parents=True, exist_ok=True)

            src = tf.extractfile(member)
            if src is None:
                continue
            with src, out_path.open("wb") as dst:
                while chunk := src.read(65536):
                    total_bytes += len(chunk)
                    if total_bytes > max_extracted_bytes:
                        raise UnsafeArchiveError(
                            f"Total extracted bytes exceed limit ({max_extracted_bytes})"
                        )
                    dst.write(chunk)
            # Strip executable bits when storing untrusted snapshots
            try:
                os.chmod(out_path, 0o644)
            except OSError:
                pass

    return ExtractResult(
        file_count=file_count,
        total_bytes=total_bytes,
        tree_hash=compute_tree_hash(dest),
        skipped_symlinks=skipped_symlinks,
    )
