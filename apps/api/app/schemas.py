"""Pydantic v2 request/response schemas for SkillHub REST API v1."""

from __future__ import annotations

import re
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

_REPO_RE = re.compile(r"^(?:https?://github\.com/)?([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+?)(?:\.git)?/?$")


class SubmitRequest(BaseModel):
    source: Literal["github", "npm", "pypi", "mcp-registry"] = "github"
    source_id: str = Field(..., min_length=2, max_length=200, description="e.g. owner/repo or https://github.com/owner/repo")
    kind: Literal["skill", "mcp_server"] = "skill"
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("source_id")
    @classmethod
    def normalize_source_id(cls, v: str, info: Any) -> str:
        raw = v.strip()
        src = (info.data or {}).get("source", "github")
        if src == "github":
            match = _REPO_RE.match(raw)
            if not match:
                raise ValueError("Provide a valid GitHub repo slug (owner/repo) or GitHub repository URL.")
            return match.group(1)
        return raw


class ClaimRequest(BaseModel):
    skill_id: str = Field(..., min_length=1, max_length=200)
    github_username: str = Field(..., min_length=1, max_length=80)
    contact_email: str | None = Field(default=None, max_length=160)
    verification_method: Literal["repo_file", "github_oauth"] = "repo_file"
    notes: str | None = Field(default=None, max_length=500)


class TakedownRequest(BaseModel):
    source_id: str = Field(..., min_length=1, max_length=200)
    requester_name: str = Field(..., min_length=1, max_length=120)
    requester_email: str = Field(..., min_length=3, max_length=160)
    reason: str = Field(..., min_length=10, max_length=2000)


class FindingReplyRequest(BaseModel):
    author_handle: str = Field(..., min_length=1, max_length=80)
    body: str = Field(..., min_length=3, max_length=2000)


class WorkerClaimRequest(BaseModel):
    worker_id: str = Field(..., min_length=1, max_length=120)
    job_types: list[Literal["summarize", "gen_tests", "run_tests"]] = Field(
        default_factory=lambda: ["summarize", "gen_tests", "run_tests"]
    )
    lease_seconds: int = Field(default=900, ge=60, le=3600)


class WorkerHeartbeatRequest(BaseModel):
    worker_id: str
    lease_seconds: int = Field(default=900, ge=60, le=3600)


class WorkerCompleteRequest(BaseModel):
    worker_id: str
    summary: str | None = Field(default=None, max_length=500)
    tasks: list[dict[str, Any]] = Field(default_factory=list)
    scores: list[dict[str, Any]] = Field(default_factory=list)


class WorkerFailRequest(BaseModel):
    worker_id: str
    error: str = Field(..., max_length=1000)


class AdminSkillStatusRequest(BaseModel):
    status: Literal["active", "delisted", "takedown"]
    reason: str = Field(default="", max_length=500)


class AdminRetryRequest(BaseModel):
    job_id: int | None = None


class AdminCreateApiKeyRequest(BaseModel):
    owner: str = Field(..., min_length=1, max_length=120)
    tier: Literal["free", "pro", "worker", "admin"] = "free"
    rate_limit_per_min: int = Field(default=60, ge=10, le=6000)
