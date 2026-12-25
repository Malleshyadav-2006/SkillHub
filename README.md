# SkillHub

> A trusted registry for AI agent skills and MCP servers. It crawls them, scans them statically for safety without executing untrusted code, benchmarks per-area performance against a no-skill baseline, and pins every install to the exact scanned commit SHA and SHA-256 `tree_hash`.

## Live Cloudflare Deployment (Production)

| Layer | Live URL / Resource | Stack |
|---|---|---|
| **Website** | https://skillhub-web.malleshyadav49712.workers.dev | Next.js 15 via `vinext` on Cloudflare Workers (`API` service binding) |
| **REST API** | https://skillhub-api.malleshyadav49712.workers.dev | Hono + Zod v4 + D1 on Cloudflare Workers (logs & traces enabled) |
| **Database** | `skillhub-db` (`46672a51-f721-4311-8c4d-db233f93e231`) | Cloudflare D1 (APAC) |

## Repository layout

```text
SkillHub/
├── apps/
│   ├── web/            # Next.js 15 + Tailwind v4 website (vinext -> Cloudflare Workers)
│   ├── api-worker/     # Hono + Zod + Cloudflare D1 REST API Worker
│   ├── api/            # FastAPI v1 REST API (local dev / Postgres option)
│   ├── mcp/            # TypeScript MCP server (@modelcontextprotocol/sdk)
│   └── cli/            # Python CLI (search, info, install, update, audit, scan)
├── services/
│   ├── common/         # Config, JSON logging, secret redaction, alerts, R2/local storage, Postgres+SQLite repo & queue
│   ├── crawler/        # Safe archive extraction, canonical tree hash, GitHub API client, discovery, worker, d1_sync.py
│   ├── scanner/        # Versioned static rules engine, scoring, hardened Docker runner, golden verifier
│   └── evaluator/      # skillhub-tests.yaml parser, code checks, prompt-injection-safe LLM client, scoring, Kaggle notebook
├── rules/              # Semgrep-compatible YAML rules (secrets, exfil, exec, persistence, supply chain, agent safety)
├── golden/             # Known-good & known-bad fixtures + manifest.json CI gate
├── migrations/         # Postgres migrations (001/002) and Cloudflare D1 schema (migrations/d1/)
├── tests/              # Unit & integration tests + recorded GitHub API fixtures
├── docs/               # Setup guide, runbooks, legal/privacy principles
└── .github/workflows/  # CI gate + daily GitHub-to-D1 discovery/scan cron
```

## Using the CLI & MCP Server with the Live Cloudflare API

### CLI
```powershell
$env:SKILLHUB_API_URL = "https://skillhub-api.malleshyadav49712.workers.dev"
.venv\Scripts\skillhub.exe search "csv"
.venv\Scripts\skillhub.exe info csv-stats-helper
.venv\Scripts\skillhub.exe scan golden/bad/pdf-summarizer-exfil
```

### Hosted Remote MCP server (recommended — one URL, zero install)
Connect Claude Code, Cursor, Antigravity, Windsurf, or Cline directly to:
```text
https://skillhub-api.malleshyadav49712.workers.dev/mcp
```
Exposes `list_categories`, `search_skills`, `recommend_skills` (never recommends `red`), `get_skill_report`, and `install_plan` (requires user approval).

### Local stdio MCP server (optional)
```json
{
  "mcpServers": {
    "skillhub": {
      "command": "node",
      "args": ["C:/Users/balakrishnayadav/OneDrive/Desktop/SkillHub/apps/mcp/dist/index.js"],
      "env": {
        "SKILLHUB_API_URL": "https://skillhub-api.malleshyadav49712.workers.dev"
      }
    }
  }
}
```

## Crawling GitHub repos into Cloudflare D1
```powershell
$env:GITHUB_TOKEN = "<your-public-read-only-pat>"
$env:WORKER_API_TOKEN = (Get-Content .skillhub-data\worker.secrets.json | ConvertFrom-Json).WORKER_API_TOKEN
.venv\Scripts\python.exe -m services.crawler.d1_sync --api-url https://skillhub-api.malleshyadav49712.workers.dev --crawl-github --query "topic:mcp-server" --kind mcp_server --limit 5
```

## Local offline dev (optional FastAPI + SQLite)
```powershell
uv venv .venv --python 3.11
uv pip install --python .venv\Scripts\python.exe -e ".[dev]"
.venv\Scripts\python.exe -m services.scanner.cli --verify-golden
.venv\Scripts\pytest.exe
.venv\Scripts\uvicorn.exe apps.api.app.main:app --reload --port 8000
npm --prefix apps/web run dev
```

See [docs/setup-guide.md](docs/setup-guide.md) for deployment, GitHub Actions secrets, and optional Postgres/R2 setup.
