"""Narrow-privilege API endpoints for Kaggle/Colab batch GPU workers (spec section 11.6).

Protected strictly by WORKER_API_TOKEN; notebooks never hold DB or GitHub credentials.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException

from apps.api.app.auth import require_worker_token
from apps.api.app.schemas import (
    WorkerClaimRequest,
    WorkerCompleteRequest,
    WorkerFailRequest,
    WorkerHeartbeatRequest,
)
from services.common.db import get_repository

router = APIRouter(prefix="/v1/worker", tags=["worker"], dependencies=[Depends(require_worker_token)])


@router.post("/claim")
def worker_claim(payload: WorkerClaimRequest) -> dict[str, Any]:
    repo = get_repository()
    repo.reap_expired_leases()
    job = repo.claim_job(
        payload.worker_id,
        job_types=list(payload.job_types),
        lease_seconds=payload.lease_seconds,
    )
    return {"job": job}


@router.post("/jobs/{job_id}/heartbeat")
def worker_heartbeat(job_id: int, payload: WorkerHeartbeatRequest) -> dict[str, Any]:
    repo = get_repository()
    ok = repo.heartbeat_job(job_id, payload.worker_id, lease_seconds=payload.lease_seconds)
    if not ok:
        raise HTTPException(status_code=409, detail="Job lease lost or not owned by this worker")
    return {"ok": True}


@router.post("/jobs/{job_id}/complete")
def worker_complete(job_id: int, payload: WorkerCompleteRequest) -> dict[str, Any]:
    repo = get_repository()
    jobs = repo.list_jobs(limit=200)
    match = next((j for j in jobs if int(j["id"]) == job_id), None)
    if match and match["payload"].get("version_id"):
        version_id = str(match["payload"]["version_id"])
        if payload.summary:
            repo.update_version_summary(version_id, payload.summary)
        if payload.tasks or payload.scores:
            repo.save_scores_and_tasks(version_id=version_id, tasks=payload.tasks, scores=payload.scores)
    repo.complete_job(job_id, payload.worker_id)
    return {"ok": True, "job_id": job_id}


@router.post("/jobs/{job_id}/fail")
def worker_fail(job_id: int, payload: WorkerFailRequest) -> dict[str, Any]:
    repo = get_repository()
    next_state = repo.fail_job(job_id, payload.worker_id, payload.error)
    return {"ok": True, "next_state": next_state}
