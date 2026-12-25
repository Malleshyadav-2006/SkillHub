"""Shared environment configuration loaded cleanly from process env / .env."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(REPO_ROOT / ".env", override=False)


def _bool_env(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True, slots=True)
class Settings:
    database_url: str = ""
    local_db_path: str = ".skillhub-data/skillhub.db"
    auto_seed_demo: bool = True

    supabase_url: str = ""
    supabase_anon_key: str = ""

    r2_account_id: str = ""
    r2_access_key: str = ""
    r2_secret: str = ""
    r2_bucket: str = "skillhub-private"
    local_storage_dir: str = ".skillhub-data/storage"

    github_app_id: str = ""
    github_app_private_key: str = ""
    github_app_installation_id: str = ""
    github_token: str = ""
    crawler_contact_email: str = "maintainer@skillhub.example"

    scanner_version: str = "1.0.0"
    ruleset_version: str = "1.0.0"
    scanner_use_docker: bool = False
    scanner_docker_image: str = "skillhub-scanner:1.0.0"

    llm_base_url: str = ""
    llm_api_key: str = ""
    llm_model: str = "qwen2.5-coder:7b-instruct"

    cors_origins: tuple[str, ...] = field(
        default_factory=lambda: ("http://localhost:3000", "http://127.0.0.1:3000")
    )
    worker_api_token: str = ""
    admin_api_token: str = ""
    api_key_pepper: str = "dev-change-me-in-production"

    sentry_dsn: str = ""
    alert_webhook_url: str = ""
    log_level: str = "INFO"
    environment: str = "development"

    @property
    def uses_postgres(self) -> bool:
        return bool(self.database_url and self.database_url.startswith(("postgres://", "postgresql://")))

    @property
    def uses_r2(self) -> bool:
        return bool(self.r2_account_id and self.r2_access_key and self.r2_secret and self.r2_bucket)

    @property
    def resolved_local_db(self) -> Path:
        p = Path(self.local_db_path)
        return p if p.is_absolute() else REPO_ROOT / p

    @property
    def resolved_local_storage(self) -> Path:
        p = Path(self.local_storage_dir)
        return p if p.is_absolute() else REPO_ROOT / p


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    raw_cors = os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
    cors = tuple(origin.strip() for origin in raw_cors.split(",") if origin.strip())
    return Settings(
        database_url=os.getenv("DATABASE_URL", "").strip(),
        local_db_path=os.getenv("SKILLHUB_LOCAL_DB_PATH", ".skillhub-data/skillhub.db").strip(),
        auto_seed_demo=_bool_env("SKILLHUB_AUTO_SEED_DEMO", True),
        supabase_url=os.getenv("SUPABASE_URL", "").strip(),
        supabase_anon_key=os.getenv("SUPABASE_ANON_KEY", "").strip(),
        r2_account_id=os.getenv("R2_ACCOUNT_ID", "").strip(),
        r2_access_key=os.getenv("R2_ACCESS_KEY", "").strip(),
        r2_secret=os.getenv("R2_SECRET", "").strip(),
        r2_bucket=os.getenv("R2_BUCKET", "skillhub-private").strip(),
        local_storage_dir=os.getenv("SKILLHUB_LOCAL_STORAGE_DIR", ".skillhub-data/storage").strip(),
        github_app_id=os.getenv("GITHUB_APP_ID", "").strip(),
        github_app_private_key=os.getenv("GITHUB_APP_PRIVATE_KEY", "").replace("\\n", "\n").strip(),
        github_app_installation_id=os.getenv("GITHUB_APP_INSTALLATION_ID", "").strip(),
        github_token=os.getenv("GITHUB_TOKEN", "").strip(),
        crawler_contact_email=os.getenv("CRAWLER_CONTACT_EMAIL", "maintainer@skillhub.example").strip(),
        scanner_version=os.getenv("SCANNER_VERSION", "1.0.0").strip(),
        ruleset_version=os.getenv("RULESET_VERSION", "1.0.0").strip(),
        scanner_use_docker=_bool_env("SCANNER_USE_DOCKER", False),
        scanner_docker_image=os.getenv("SCANNER_DOCKER_IMAGE", "skillhub-scanner:1.0.0").strip(),
        llm_base_url=os.getenv("LLM_BASE_URL", "").strip(),
        llm_api_key=os.getenv("LLM_API_KEY", "").strip(),
        llm_model=os.getenv("LLM_MODEL", "qwen2.5-coder:7b-instruct").strip(),
        cors_origins=cors,
        worker_api_token=os.getenv("WORKER_API_TOKEN", "").strip(),
        admin_api_token=os.getenv("ADMIN_API_TOKEN", "").strip(),
        api_key_pepper=os.getenv("API_KEY_PEPPER", "dev-change-me-in-production").strip(),
        sentry_dsn=os.getenv("SENTRY_DSN", "").strip(),
        alert_webhook_url=os.getenv("ALERT_WEBHOOK_URL", "").strip(),
        log_level=os.getenv("LOG_LEVEL", "INFO").upper(),
        environment=os.getenv("ENVIRONMENT", "development").strip(),
    )
