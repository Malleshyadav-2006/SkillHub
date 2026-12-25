"""SkillHub FastAPI v1 application entrypoint."""

from __future__ import annotations

import logging
import time
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from apps.api.app.routers import admin, skills, submissions, worker
from services.common.config import get_settings
from services.common.db import get_repository
from services.common.logging import get_logger, log_event
from services.common.seed import seed_demo_if_empty

logger = get_logger("skillhub.api")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    cfg = get_settings()
    repo = get_repository(cfg)
    if not cfg.uses_postgres and cfg.auto_seed_demo:
        seeded = seed_demo_if_empty(repo)
        if seeded:
            log_event(logger, logging.INFO, "local_demo_seeded", skills_count=seeded, backend=repo.backend_name)
    log_event(logger, logging.INFO, "api_started", backend=repo.backend_name, env=cfg.environment)
    yield
    log_event(logger, logging.INFO, "api_stopped")


def create_app() -> FastAPI:
    cfg = get_settings()
    app = FastAPI(
        title="SkillHub API",
        version="1.0.0",
        description="Trusted registry REST API for AI agent skills and MCP servers.",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(cfg.cors_origins),
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-API-Key"],
    )

    @app.middleware("http")
    async def security_and_log_middleware(request: Request, call_next):  # type: ignore[no-untyped-def]
        t0 = time.monotonic()
        response = await call_next(request)
        duration_ms = round((time.monotonic() - t0) * 1000, 1)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("X-Frame-Options", "DENY")
        log_event(
            logger,
            logging.INFO,
            "http_request",
            method=request.method,
            path=request.url.path,
            status=response.status_code,
            duration_ms=duration_ms,
        )
        return response

    @app.exception_handler(StarletteHTTPException)
    @app.exception_handler(HTTPException)
    async def http_exception_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"error": {"code": f"http_{exc.status_code}", "message": str(exc.detail)}},
            headers=getattr(exc, "headers", None),
        )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            content={"error": {"code": "validation_error", "message": "Invalid request payload", "details": exc.errors()}},
        )

    @app.get("/", tags=["health"])
    def root() -> dict[str, object]:
        repo = get_repository()
        return {
            "service": "SkillHub API",
            "version": "1.0.0",
            "backend": repo.backend_name,
            "docs": "/docs",
            "health": "/health",
            "endpoints": {
                "skills": "/v1/skills",
                "stats": "/v1/stats",
                "recommend": "/v1/recommend?task=csv",
                "submit": "/v1/submit",
            },
            "web_ui": "http://localhost:3000",
        }

    @app.get("/health", tags=["health"])
    def health() -> dict[str, str]:
        repo = get_repository()
        return {"status": "ok", "backend": repo.backend_name, "scanner_version": cfg.scanner_version}

    app.include_router(skills.router)
    app.include_router(submissions.router)
    app.include_router(worker.router)
    app.include_router(admin.router)
    return app


app = create_app()
