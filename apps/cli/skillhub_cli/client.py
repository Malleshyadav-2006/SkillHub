"""HTTP client for the SkillHub REST API used by the CLI."""

from __future__ import annotations

import os
from typing import Any

import httpx


class SkillHubClient:
    def __init__(self, base_url: str | None = None, api_key: str | None = None) -> None:
        self.base_url = (base_url or os.getenv("SKILLHUB_API_URL") or "http://localhost:8000").rstrip("/")
        self.api_key = api_key or os.getenv("SKILLHUB_API_KEY") or ""

    def _headers(self) -> dict[str, str]:
        headers = {"Accept": "application/json", "User-Agent": "SkillHubCLI/0.1.0"}
        if self.api_key:
            headers["X-API-Key"] = self.api_key
        return headers

    def search(self, query: str, *, min_safety: str = "", area: str = "") -> dict[str, Any]:
        params = {"q": query, "min_safety": min_safety, "area": area, "limit": 20}
        with httpx.Client(timeout=20.0) as client:
            resp = client.get(f"{self.base_url}/v1/skills", params=params, headers=self._headers())
            resp.raise_for_status()
            return resp.json()

    def info(self, skill_id: str) -> dict[str, Any]:
        with httpx.Client(timeout=20.0) as client:
            resp = client.get(f"{self.base_url}/v1/skills/{skill_id}", headers=self._headers())
            resp.raise_for_status()
            return resp.json()

    def download_github_tarball(self, source_id: str, commit_sha: str) -> bytes:
        url = f"https://api.github.com/repos/{source_id}/tarball/{commit_sha}"
        with httpx.Client(timeout=60.0, follow_redirects=True) as client:
            resp = client.get(url, headers={"User-Agent": "SkillHubCLI/0.1.0"})
            resp.raise_for_status()
            return resp.content
