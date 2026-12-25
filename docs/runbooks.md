# SkillHub Runbooks

## 1. Dead jobs spike
1. Open `/admin` or call `GET /v1/admin/jobs?state=dead` with `ADMIN_API_TOKEN`.
2. Inspect `last_error` (secrets are redacted automatically).
3. If transient (GitHub outage, rate limit, DNS), call `POST /v1/admin/jobs/retry` to requeue.

## 2. Scanner ruleset upgrade
1. Bump `ruleset_version` in `rules/ruleset.json` and `.env` (`RULESET_VERSION`).
2. Update `golden/manifest.json` if expected scores intentionally changed.
3. Run `python -m services.scanner.cli --verify-golden`.
4. Call `POST /v1/admin/requeue-outdated` to re-scan active skills at their pinned SHAs.

## 3. Emergency takedown / malicious drift incident
1. Set status immediately: `POST /v1/admin/skills/<id>/status` with `{"status": "takedown", "reason": "..."}`.
2. Verify it disappears from `GET /v1/skills` and `GET /v1/recommend`.
3. Rotate any compromised `WORKER_API_TOKEN` or `ADMIN_API_TOKEN` in platform secrets.

## 4. Database restore drill
1. Take a Supabase Postgres snapshot or `pg_dump`.
2. Restore to a staging Supabase project and run `pytest tests/integration/`.
