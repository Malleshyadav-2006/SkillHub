"""Private object storage abstraction: Cloudflare R2 (S3-compatible) with local fallback."""

from __future__ import annotations

from pathlib import Path
from typing import Protocol

from services.common.config import Settings, get_settings


class ObjectStore(Protocol):
    def put_bytes(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str: ...
    def get_bytes(self, key: str) -> bytes: ...
    def exists(self, key: str) -> bool: ...


def _sanitize_key(key: str) -> str:
    clean = key.replace("\\", "/").lstrip("/")
    parts = [p for p in clean.split("/") if p not in ("", ".")]
    if any(p == ".." for p in parts):
        raise ValueError(f"Unsafe storage key rejected: {key!r}")
    return "/".join(parts)


class LocalObjectStore:
    """Stores private snapshots/transcripts in a local folder outside any web root."""

    def __init__(self, root: Path) -> None:
        self.root = root.resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    def _path(self, key: str) -> Path:
        safe = _sanitize_key(key)
        dest = (self.root / safe).resolve()
        if not dest.is_relative_to(self.root):
            raise ValueError(f"Storage path traversal rejected: {key!r}")
        return dest

    def put_bytes(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        safe = _sanitize_key(key)
        dest = self._path(safe)
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
        return safe

    def get_bytes(self, key: str) -> bytes:
        return self._path(key).read_bytes()

    def exists(self, key: str) -> bool:
        return self._path(key).is_file()


class R2ObjectStore:
    """Cloudflare R2 private bucket via boto3 S3-compatible endpoint."""

    def __init__(self, account_id: str, access_key: str, secret_key: str, bucket: str) -> None:
        import boto3

        self.bucket = bucket
        self._client = boto3.client(
            "s3",
            endpoint_url=f"https://{account_id}.r2.cloudflarestorage.com",
            aws_access_key_id=access_key,
            aws_secret_access_key=secret_key,
            region_name="auto",
        )

    def put_bytes(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        safe = _sanitize_key(key)
        self._client.put_object(Bucket=self.bucket, Key=safe, Body=data, ContentType=content_type)
        return safe

    def get_bytes(self, key: str) -> bytes:
        safe = _sanitize_key(key)
        resp = self._client.get_object(Bucket=self.bucket, Key=safe)
        return resp["Body"].read()

    def exists(self, key: str) -> bool:
        safe = _sanitize_key(key)
        try:
            self._client.head_object(Bucket=self.bucket, Key=safe)
            return True
        except Exception:
            return False


def get_object_store(settings: Settings | None = None) -> ObjectStore:
    cfg = settings or get_settings()
    if cfg.uses_r2:
        return R2ObjectStore(
            account_id=cfg.r2_account_id,
            access_key=cfg.r2_access_key,
            secret_key=cfg.r2_secret,
            bucket=cfg.r2_bucket,
        )
    return LocalObjectStore(cfg.resolved_local_storage)
