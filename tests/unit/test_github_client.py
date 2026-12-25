import json
from pathlib import Path

import httpx

from services.crawler.github_client import GitHubClient


def test_github_client_etag_304_and_recorded_fixtures() -> None:
    fixture = json.loads(
        (Path(__file__).resolve().parents[1] / "fixtures" / "github_repo_responses.json").read_text(encoding="utf-8")
    )
    seen_etags: list[str | None] = []

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/repos/skillhub-test/sample-pdf-skill":
            inm = request.headers.get("If-None-Match")
            seen_etags.append(inm)
            if inm == '"etag-v1"':
                return httpx.Response(304, headers={"ETag": '"etag-v1"', "X-RateLimit-Remaining": "4998"})
            return httpx.Response(200, json=fixture["repo"], headers={"ETag": '"etag-v1"', "X-RateLimit-Remaining": "4999"})
        if request.url.path.endswith("/commits/main"):
            return httpx.Response(200, json=fixture["commit"], headers={"X-RateLimit-Remaining": "4997"})
        if request.url.path.endswith("/tags"):
            return httpx.Response(200, json=fixture["tags"], headers={"X-RateLimit-Remaining": "4996"})
        return httpx.Response(404)

    gh = GitHubClient(transport=httpx.MockTransport(handler), contact_email="ci@skillhub.example")
    try:
        r1 = gh.get_repo("skillhub-test/sample-pdf-skill")
        assert r1.not_modified is False
        assert r1.etag == '"etag-v1"'
        r2 = gh.get_repo("skillhub-test/sample-pdf-skill")
        assert r2.not_modified is True
        assert seen_etags == [None, '"etag-v1"']
        sha, tag = gh.resolve_head_sha("skillhub-test/sample-pdf-skill")
        assert sha == fixture["commit"]["sha"]
        assert tag == "v1.0.0"
    finally:
        gh.close()
