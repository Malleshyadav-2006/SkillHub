from pathlib import Path

from fastapi.testclient import TestClient

from apps.api.app.main import create_app
from apps.api.app.rate_limit import rate_limiter
from services.common.config import get_settings
from services.common.db import reset_repository_singleton


def test_full_api_pipeline_and_auth_guards(tmp_path: Path, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    db_file = tmp_path / "api_test.db"
    monkeypatch.setenv("DATABASE_URL", "")
    monkeypatch.setenv("SKILLHUB_LOCAL_DB_PATH", str(db_file))
    monkeypatch.setenv("SKILLHUB_AUTO_SEED_DEMO", "true")
    monkeypatch.setenv("WORKER_API_TOKEN", "worker-secret-test")
    monkeypatch.setenv("ADMIN_API_TOKEN", "admin-secret-test")
    get_settings.cache_clear()
    reset_repository_singleton()
    rate_limiter.reset()

    app = create_app()
    with TestClient(app) as client:
        # Root, health & consistent 404 envelope
        root = client.get("/")
        assert root.status_code == 200 and root.json()["service"] == "SkillHub API"
        missing = client.get("/does-not-exist")
        assert missing.status_code == 404 and missing.json()["error"]["code"] == "http_404"
        assert client.get("/health").json()["status"] == "ok"
        stats = client.get("/v1/stats").json()
        assert stats["total_skills"] == 9
        assert stats["grades"]["green"] == 3
        assert stats["grades"]["red"] == 4

        # Recommend NEVER returns red-grade skills
        rec = client.get("/v1/recommend", params={"task": "summarize pdf tables"}).json()
        for item in rec["items"]:
            assert item["version"]["safety_grade"] != "red"

        # Skill report + redacted finding reply
        detail = client.get("/v1/skills/pdf-summarizer").json()
        assert detail["version"]["safety_grade"] == "red"
        finding_id = detail["findings"][0]["id"]
        reply_res = client.post(
            f"/v1/findings/{finding_id}/replies",
            json={"author_handle": "ravi", "body": "We removed the secret read in next commit."},
        )
        assert reply_res.status_code == 201

        # Submit dedupe
        s1 = client.post("/v1/submit", json={"source": "github", "source_id": "https://github.com/octocat/hello-world", "kind": "skill"})
        s2 = client.post("/v1/submit", json={"source": "github", "source_id": "octocat/hello-world", "kind": "skill"})
        assert s1.status_code == 202 and s1.json()["deduplicated"] is False
        assert s2.status_code == 202 and s2.json()["deduplicated"] is True

        # Claim & Takedown
        claim = client.post("/v1/claim", json={"skill_id": "csv-stats-helper", "github_username": "octocat"})
        assert claim.status_code == 201 and "skillhub-verify=" in claim.json()["claim"]["verification_token"]

        td = client.post(
            "/v1/takedown",
            json={"source_id": "noisy-shell-helper", "requester_name": "Author", "requester_email": "a@example.com", "reason": "Requesting removal for refactor."},
        )
        assert td.status_code == 201

        # Auth guards
        assert client.post("/v1/worker/claim", json={"worker_id": "w1"}).status_code == 401
        assert client.get("/v1/admin/jobs").status_code == 401
        assert client.get("/v1/admin/jobs", headers={"Authorization": "Bearer admin-secret-test"}).status_code == 200

        # Admin delist hides skill from public search
        delist = client.post(
            "/v1/admin/skills/noisy-shell-helper/status",
            headers={"Authorization": "Bearer admin-secret-test"},
            json={"status": "takedown", "reason": "honored request"},
        )
        assert delist.status_code == 200
        search_res = client.get("/v1/skills", params={"q": "noisy-shell-helper"}).json()
        assert search_res["total"] == 0

    reset_repository_singleton()
    get_settings.cache_clear()
