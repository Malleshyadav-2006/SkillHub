"""Public submission, author claim, finding reply, and takedown endpoints."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status

from apps.api.app.auth import enforce_public_rate_limit
from apps.api.app.schemas import ClaimRequest, FindingReplyRequest, SubmitRequest, TakedownRequest
from services.common.db import get_repository
from services.common.queue import make_dedupe_key

router = APIRouter(prefix="/v1", tags=["submissions"], dependencies=[Depends(enforce_public_rate_limit)])


@router.post("/submit", status_code=status.HTTP_202_ACCEPTED)
def submit_skill(payload: SubmitRequest) -> dict[str, Any]:
    repo = get_repository()
    dedupe_key = make_dedupe_key("fetch", payload.source, payload.source_id)
    job = repo.enqueue_job(
        job_type="fetch",
        payload={
            "source": payload.source,
            "source_id": payload.source_id,
            "kind": payload.kind,
            "notes": payload.notes,
            "submitted_by_user": True,
        },
        dedupe_key=dedupe_key,
        priority=30,
    )
    return {
        "accepted": True,
        "deduplicated": job is None,
        "source": payload.source,
        "source_id": payload.source_id,
        "job_id": job["id"] if job else None,
        "message": "Queued for safe pinned-SHA fetch and static safety scan."
        if job
        else "This repository is already queued or indexed.",
    }


@router.post("/claim", status_code=status.HTTP_201_CREATED)
def claim_skill(payload: ClaimRequest) -> dict[str, Any]:
    repo = get_repository()
    skill = repo.get_skill_detail(payload.skill_id)
    if not skill:
        raise HTTPException(status_code=404, detail="Skill not found in registry")
    claim = repo.create_claim(
        skill_id=skill["id"],
        github_username=payload.github_username,
        contact_email=payload.contact_email,
        verification_method=payload.verification_method,
        notes=payload.notes,
    )
    instructions = (
        f"Commit a file named `.well-known/skillhub-verify.txt` containing `{claim['verification_token']}` to the repository default branch, then request verification."
        if payload.verification_method == "repo_file"
        else "Complete GitHub OAuth sign-in matching the repository owner account to verify this claim."
    )
    return {"claim": claim, "instructions": instructions}


@router.post("/takedown", status_code=status.HTTP_201_CREATED)
def request_takedown(payload: TakedownRequest) -> dict[str, Any]:
    repo = get_repository()
    record = repo.create_takedown(
        source_id=payload.source_id,
        requester_name=payload.requester_name,
        requester_email=payload.requester_email,
        reason=payload.reason,
    )
    return {
        "takedown": record,
        "message": "Takedown request recorded with an audit trail for maintainer review.",
    }


@router.post("/findings/{finding_id}/replies", status_code=status.HTTP_201_CREATED)
def reply_to_finding(finding_id: str, payload: FindingReplyRequest) -> dict[str, Any]:
    repo = get_repository()
    reply = repo.add_finding_reply(finding_id, payload.author_handle, payload.body)
    if not reply:
        raise HTTPException(status_code=404, detail="Finding not found")
    return {"reply": reply}
