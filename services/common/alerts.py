"""Webhook alerting (Discord / Slack / generic JSON webhook) for ops events."""

from __future__ import annotations

import logging
from typing import Any

import httpx

from services.common.config import get_settings
from services.common.logging import get_logger, log_event
from services.common.redaction import redact_dict

logger = get_logger("skillhub.alerts")


def send_alert(event: str, severity: str, details: dict[str, Any]) -> bool:
    """Send an ops alert if ALERT_WEBHOOK_URL is configured; always emit structured log."""
    safe_details = redact_dict(details)
    log_event(logger, logging.WARNING, f"alert:{event}", severity=severity, details=safe_details)

    webhook = get_settings().alert_webhook_url
    if not webhook:
        return False

    body = {
        "content": f"[SkillHub][{severity.upper()}] {event}: {safe_details}",
        "event": event,
        "severity": severity,
        "details": safe_details,
    }
    try:
        resp = httpx.post(webhook, json=body, timeout=5.0)
        return 200 <= resp.status_code < 300
    except httpx.HTTPError as exc:
        log_event(logger, logging.ERROR, "alert_delivery_failed", error=str(exc))
        return False
