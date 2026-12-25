# SkillHub Production Setup Guide (Cloudflare Workers + D1)

SkillHub is currently deployed on **Cloudflare Workers + D1** (zero Supabase/Neon cost).

## 1. Active Resources
- **Website Worker:** `skillhub-web` → https://skillhub-web.malleshyadav49712.workers.dev
- **API Worker:** `skillhub-api` → https://skillhub-api.malleshyadav49712.workers.dev
- **D1 Database:** `skillhub-db` (`46672a51-f721-4311-8c4d-db233f93e231`, APAC)
- **Local encrypted-upload secrets file (gitignored):** `.skillhub-data/worker.secrets.json` (`ADMIN_API_TOKEN`, `WORKER_API_TOKEN`, `API_KEY_PEPPER`)

## 2. Enable Automated Daily Crawling (GitHub Actions)
Push this repository to GitHub, then add these secrets under **Settings → Secrets and variables → Actions**:
- `SKILLHUB_API_URL` = `https://skillhub-api.malleshyadav49712.workers.dev`
- `WORKER_API_TOKEN` = copy from `.skillhub-data/worker.secrets.json` (never commit!)
- `GITHUB_TOKEN` → **name it `CRAWLER_GITHUB_TOKEN`** in GitHub Secrets (GitHub reserves the `GITHUB_` prefix). Use a fine-grained PAT with **Public repositories (read-only)**. If omitted, the workflow falls back to the built-in `github.token`.
- `CRAWLER_CONTACT_EMAIL` = contact email sent in the crawler `User-Agent`

[.github/workflows/crawler.yml](file:///c:/Users/balakrishnayadav/OneDrive/Desktop/SkillHub/.github/workflows/crawler.yml) runs daily at `03:00 UTC` (and supports manual **Run workflow**).

## 3. Redeploying Cloudflare Workers
If your `cf` OAuth token expires, re-authenticate first with `cf auth login`.

```powershell
# API Worker
Push-Location apps/api-worker
npm run typecheck
cf build
cf deploy --prebuilt --secrets-file "..\..\.skillhub-data\worker.secrets.json"
Pop-Location

# Website Worker
Push-Location apps/web
npm run deploy:vinext
Pop-Location
```

## 4. Rotating Secrets
1. Update `.skillhub-data/worker.secrets.json` locally (never commit).
2. Re-run `cf deploy --prebuilt --secrets-file "..\..\.skillhub-data\worker.secrets.json"` in `apps/api-worker`.
3. Update `WORKER_API_TOKEN` in GitHub Actions secrets and any Kaggle/Colab notebooks.

## 5. Admin Operations Console
Visit https://skillhub-web.malleshyadav49712.workers.dev/admin and paste `ADMIN_API_TOKEN` from `.skillhub-data/worker.secrets.json` (kept in browser memory only).

## 6. Optional Upgrades
- **Custom domain:** attach a Cloudflare zone route to `skillhub-web` and update `CORS_ORIGINS` in `apps/api-worker/cloudflare.config.ts`.
- **LLM summaries:** upload `services/evaluator/notebooks/skillhub_batch_gpu.ipynb` to Kaggle/Colab with **only** `SKILLHUB_API_URL` and `WORKER_API_TOKEN` as secrets.
- **Hardened Docker scanner:** install Docker to run Semgrep + gitleaks in `services/scanner/Dockerfile` (`--network none --read-only`).
- **Postgres option:** `apps/api/` and `migrations/001_initial_schema.sql` + `002_rls_and_indexes.sql` remain ready if you ever switch to managed Postgres (`DATABASE_URL`).
