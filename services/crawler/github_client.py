"""Official GitHub REST API client implementing spec section 8.3.

Features:
  - Uses official GitHub REST APIs only (never scrapes HTML)
  - Optional GitHub App JWT -> installation token auth, or PAT fallback
  - Conditional requests (ETag / If-None-Match) returning cached 304 markers
  - Rate-limit and Retry-After handling with exponential backoff + jitter
  - Clear User-Agent with contact address
"""

from __future__ import annotations

import random
import time
from dataclasses import dataclass
from typing import Any

import httpx

from services.common.alerts import send_alert


@dataclass(slots=True)
class GitHubResponse:
    status_code: int
    data: Any
    etag: str | None
    rate_remaining: int | None
    not_modified: bool = False


class GitHubClient:
    BASE_URL = "https://api.github.com"

    def __init__(
        self,
        *,
        token: str = "",
        app_id: str = "",
        app_private_key: str = "",
        installation_id: str = "",
        contact_email: str = "maintainer@skillhub.example",
        transport: httpx.BaseTransport | None = None,
        max_retries: int = 3,
    ) -> None:
        self._token = token
        self._app_id = app_id
        self._app_private_key = app_private_key
        self._installation_id = installation_id
        self._user_agent = f"SkillHubCrawler/1.0 (+mailto:{contact_email})"
        self._max_retries = max_retries
        self._client = httpx.Client(
            base_url=self.BASE_URL,
            timeout=30.0,
            follow_redirects=True,
            transport=transport,
        )
        self._etag_cache: dict[str, tuple[str, Any]] = {}
        self.last_rate_remaining: int | None = None

    def close(self) -> None:
        self._client.close()

    def _get_auth_token(self) -> str:
        if self._token:
            return self._token
        if self._app_id and self._app_private_key and self._installation_id:
            import jwt

            now = int(time.time())
            encoded = jwt.encode(
                {"iat": now - 60, "exp": now + 540, "iss": self._app_id},
                self._app_private_key,
                algorithm="RS256",
            )
            resp = self._client.post(
                f"/app/installations/{self._installation_id}/access_tokens",
                headers={
                    "Authorization": f"Bearer {encoded}",
                    "Accept": "application/vnd.github+json",
                    "User-Agent": self._user_agent,
                },
            )
            resp.raise_for_status()
            self._token = resp.json()["token"]
            return self._token
        return ""

    def _headers(self, etag: str | None = None) -> dict[str, str]:
        headers = {
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": self._user_agent,
        }
        tok = self._get_auth_token()
        if tok:
            headers["Authorization"] = f"Bearer {tok}"
        if etag:
            headers["If-None-Match"] = etag
        return headers

    def get_json(self, path: str, *, params: dict[str, Any] | None = None, etag: str | None = None) -> GitHubResponse:
        cache_key = f"{path}?{sorted((params or {}).items())}"
        cached = self._etag_cache.get(cache_key)
        if_none_match = etag or (cached[0] if cached else None)

        for attempt in range(self._max_retries + 1):
            resp = self._client.get(path, params=params, headers=self._headers(if_none_match))
            rem = resp.headers.get("X-RateLimit-Remaining")
            self.last_rate_remaining = int(rem) if rem and rem.isdigit() else self.last_rate_remaining

            if resp.status_code == 304:
                return GitHubResponse(
                    status_code=304,
                    data=cached[1] if cached else None,
                    etag=resp.headers.get("ETag") or if_none_match,
                    rate_remaining=self.last_rate_remaining,
                    not_modified=True,
                )

            if resp.status_code in (403, 429) and attempt < self._max_retries:
                retry_after = resp.headers.get("Retry-After")
                if retry_after and retry_after.isdigit():
                    sleep_s = min(60.0, float(retry_after))
                elif self.last_rate_remaining == 0:
                    send_alert("github_rate_limit_exhausted", "high", {"path": path})
                    sleep_s = min(60.0, 2.0 ** attempt + random.uniform(0.1, 1.0))
                else:
                    sleep_s = min(60.0, 2.0 ** attempt + random.uniform(0.1, 1.0))
                time.sleep(sleep_s)
                continue

            resp.raise_for_status()
            new_etag = resp.headers.get("ETag")
            body = resp.json()
            if new_etag:
                self._etag_cache[cache_key] = (new_etag, body)
            return GitHubResponse(
                status_code=resp.status_code,
                data=body,
                etag=new_etag,
                rate_remaining=self.last_rate_remaining,
                not_modified=False,
            )

        raise RuntimeError(f"GitHub request failed after retries: {path}")

    def search_repositories(self, query: str, *, page: int = 1, per_page: int = 30) -> GitHubResponse:
        return self.get_json(
            "/search/repositories",
            params={"q": query, "sort": "stars", "order": "desc", "page": page, "per_page": per_page},
        )

    def get_repo(self, owner_repo: str, *, etag: str | None = None) -> GitHubResponse:
        return self.get_json(f"/repos/{owner_repo}", etag=etag)

    def resolve_head_sha(self, owner_repo: str, branch: str | None = None) -> tuple[str, str | None]:
        repo_resp = self.get_repo(owner_repo)
        default_branch = branch or repo_resp.data["default_branch"]
        commit_resp = self.get_json(f"/repos/{owner_repo}/commits/{default_branch}")
        sha = str(commit_resp.data["sha"])
        tag: str | None = None
        try:
            tags_resp = self.get_json(f"/repos/{owner_repo}/tags", params={"per_page": 1})
            if tags_resp.data:
                tag = str(tags_resp.data[0]["name"])
        except Exception:
            pass
        return sha, tag

    def download_tarball(self, owner_repo: str, commit_sha: str, max_bytes: int = 25 * 1024 * 1024) -> bytes:
        with self._client.stream(
            "GET",
            f"/repos/{owner_repo}/tarball/{commit_sha}",
            headers=self._headers(),
        ) as resp:
            resp.raise_for_status()
            chunks: list[bytes] = []
            total = 0
            for chunk in resp.iter_bytes(65536):
                total += len(chunk)
                if total > max_bytes:
                    raise ValueError(f"Archive stream exceeds limit ({max_bytes} bytes)")
                chunks.append(chunk)
            return b"".join(chunks)
