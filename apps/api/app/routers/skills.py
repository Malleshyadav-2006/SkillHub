"""Public read endpoints for SkillHub REST API v1."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from apps.api.app.auth import enforce_public_rate_limit
from services.common.db import get_repository

router = APIRouter(prefix="/v1", tags=["skills"], dependencies=[Depends(enforce_public_rate_limit)])


@router.get("/skills")
def list_skills(
    response: Response,
    q: str = Query(default="", max_length=200),
    kind: str = Query(default="", pattern="^(|skill|mcp_server)$"),
    min_safety: str = Query(default="", pattern="^(|green|yellow|red)$"),
    area: str = Query(default="", max_length=80),
    license: str = Query(default="", max_length=60),
    sort: str = Query(default="safety", pattern="^(safety|stars|recent|performance|flagged)$"),
    limit: int = Query(default=24, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    response.headers["Cache-Control"] = "public, s-maxage=60, stale-while-revalidate=120"
    repo = get_repository()
    return repo.search_skills(
        q=q,
        kind=kind,
        min_safety=min_safety,
        area=area,
        license_filter=license,
        sort=sort,
        limit=limit,
        offset=offset,
    )


@router.get("/skills/{skill_id:path}/versions/{sha}")
def get_version_report(skill_id: str, sha: str, response: Response) -> dict[str, Any]:
    response.headers["Cache-Control"] = "public, s-maxage=300, stale-while-revalidate=600"
    repo = get_repository()
    report = repo.get_version_report(skill_id, sha)
    if not report:
        raise HTTPException(status_code=404, detail="Skill or version not found")
    return report


@router.get("/skills/{skill_id:path}")
def get_skill(skill_id: str, response: Response) -> dict[str, Any]:
    response.headers["Cache-Control"] = "public, s-maxage=60, stale-while-revalidate=120"
    repo = get_repository()
    detail = repo.get_skill_detail(skill_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Skill not found")
    return detail


@router.get("/recommend")
def recommend(
    response: Response,
    task: str = Query(default="", max_length=400),
    area: str = Query(default="", max_length=80),
    min_safety: str = Query(default="yellow", pattern="^(green|yellow)$"),
    limit: int = Query(default=5, ge=1, le=20),
) -> dict[str, Any]:
    """Never recommends red-grade skills. Always returns confidence and test model metadata."""
    response.headers["Cache-Control"] = "public, s-maxage=60, stale-while-revalidate=120"
    repo = get_repository()
    items = repo.recommend_skills(task=task, area=area, min_safety=min_safety, limit=limit)
    return {
        "query": {"task": task, "area": area, "min_safety": min_safety},
        "policy": "Red-grade skills are excluded from recommendations. Always review findings and get user approval before installing.",
        "items": items,
    }


@router.get("/stats")
def stats(response: Response) -> dict[str, Any]:
    response.headers["Cache-Control"] = "public, s-maxage=60, stale-while-revalidate=120"
    repo = get_repository()
    return repo.get_stats()
