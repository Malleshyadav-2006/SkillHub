"""Authentication guards for public API keys, narrow worker tokens, and admin tokens."""

from __future__ import annotations

import hmac
from typing import Any

from fastapi import Header, HTTPException, Request, status

from apps.api.app.rate_limit import rate_limiter
from services.common.config import get_settings
from services.common.db import get_repository


def _extract_bearer(authorization: str | None) -> str:
    if not authorization:
        return ""
    parts = authorization.strip().split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return ""


def enforce_public_rate_limit(
    request: Request,
    x_api_key: str | None = Header(default=None),
) -> dict[str, Any]:
    cfg = get_settings()
    if x_api_key:
        repo = get_repository(cfg)
        key_rec = repo.verify_api_key(x_api_key, cfg.api_key_pepper)
        if not key_rec:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or revoked API key")
        limit = int(key_rec["rate_limit_per_min"])
        bucket = f"key:{key_rec['id']}"
    else:
        client_ip = request.client.host if request.client else "unknown"
        limit = 120
        bucket = f"ip:{client_ip}"

    ok, remaining = rate_limiter.allow(bucket, limit)
    if not ok:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Rate limit exceeded. Retry in {remaining}s.",
            headers={"Retry-After": str(remaining)},
        )
    return {"bucket": bucket, "remaining": remaining}


def require_worker_token(authorization: str | None = Header(default=None)) -> str:
    cfg = get_settings()
    token = _extract_bearer(authorization)
    if not cfg.worker_api_token:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="WORKER_API_TOKEN is not configured on the server.",
        )
    if not token or not hmac.compare_digest(token, cfg.worker_api_token):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid worker token")
    return "worker"


def require_admin_token(authorization: str | None = Header(default=None)) -> str:
    cfg = get_settings()
    token = _extract_bearer(authorization)
    if not cfg.admin_api_token:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="ADMIN_API_TOKEN is not configured on the server.",
        )
    if not token or not hmac.compare_digest(token, cfg.admin_api_token):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid admin token")
    return "admin"
