"""Admin/operations endpoints gated by ADMIN_API_TOKEN (spec section 17)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query

from apps.api.app.auth import require_admin_token
from apps.api.app.schemas import (
    AdminCreateApiKeyRequest,
    AdminRetryRequest,
    AdminSkillStatusRequest,
)
from services.common.config import get_settings
from services.common.db import get_repository

router = APIRouter(prefix="/v1/admin", tags=["admin"], dependencies=[Depends(require_admin_token)])


@router.get("/jobs")
def admin_list_jobs(
    state: str = Query(default="", pattern="^(|queued|running|done|failed|dead)$"),
    limit: int = Query(default=50, ge=1, le=200),
) -> dict[str, Any]:
    repo = get_repository()
    return {"items": repo.list_jobs(state=state, limit=limit)}


@router.post("/jobs/retry")
def admin_retry_jobs(payload: AdminRetryRequest) -> dict[str, Any]:
    repo = get_repository()
    count = repo.retry_dead_jobs(job_id=payload.job_id)
    return {"requeued": count}


@router.post("/requeue-outdated")
def admin_requeue_outdated() -> dict[str, Any]:
    cfg = get_settings()
    repo = get_repository(cfg)
    count = repo.requeue_outdated_versions(cfg.scanner_version, cfg.ruleset_version)
    return {
        "requeued": count,
        "scanner_version": cfg.scanner_version,
        "ruleset_version": cfg.ruleset_version,
    }


@router.get("/takedowns")
def admin_list_takedowns() -> dict[str, Any]:
    repo = get_repository()
    return {"items": repo.list_takedowns()}


@router.post("/skills/{skill_id:path}/status")
def admin_set_skill_status(skill_id: str, payload: AdminSkillStatusRequest) -> dict[str, Any]:
    repo = get_repository()
    updated = repo.set_skill_status(skill_id, payload.status, payload.reason)
    if not updated:
        raise HTTPException(status_code=404, detail="Skill not found")
    return {"skill": updated}


@router.post("/api-keys")
def admin_create_api_key(payload: AdminCreateApiKeyRequest) -> dict[str, Any]:
    cfg = get_settings()
    repo = get_repository(cfg)
    raw_key, record = repo.create_api_key(
        owner=payload.owner,
        tier=payload.tier,
        rate_limit_per_min=payload.rate_limit_per_min,
        pepper=cfg.api_key_pepper,
    )
    return {
        "api_key": raw_key,
        "record": record,
        "warning": "Store this key now; SkillHub only stores its SHA-256 hash and cannot show it again.",
    }
