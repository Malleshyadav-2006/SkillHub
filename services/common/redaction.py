"""Secret redaction utilities used across scanner findings, logs, and transcripts."""

from __future__ import annotations

import re

_SECRET_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (
        re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----.*?-----END (?:RSA |EC |OPENSSH )?PRIVATE KEY-----", re.DOTALL),
        "[REDACTED_PRIVATE_KEY]",
    ),
    (re.compile(r"\bsk-[A-Za-z0-9_-]{16,}"), "sk-[REDACTED]"),
    (re.compile(r"\bgh[pousr]_[A-Za-z0-9]{16,}"), "gh_[REDACTED]"),
    (re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "AKIA[REDACTED]"),
    (re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{12,}"), "xox-[REDACTED]"),
    (re.compile(r"\bAIza[0-9A-Za-z_-]{30,}"), "AIza[REDACTED]"),
    (
        re.compile(
            r"(?i)((?:api[_-]?key|secret|token|password|passwd|authorization)\s*[:=]\s*['\"]?)([^'\"\s,;]{8,})(['\"]?)"
        ),
        r"\1[REDACTED]\3",
    ),
    (re.compile(r"(?i)(Bearer\s+)[A-Za-z0-9._~+/=-]{16,}"), r"\1[REDACTED]"),
]


def redact_secrets(text: str, max_len: int = 240) -> str:
    """Redact potential credentials from arbitrary text and truncate safely."""
    if not text:
        return ""
    out = text
    for pattern, replacement in _SECRET_PATTERNS:
        out = pattern.sub(replacement, out)
    out = " ".join(out.splitlines()).strip()
    if len(out) > max_len:
        out = out[: max_len - 3] + "..."
    return out


def redact_dict(data: object) -> object:
    """Recursively redact sensitive keys/values in structured log payloads."""
    sensitive_key_parts = ("secret", "token", "password", "private_key", "api_key", "authorization", "cookie")
    if isinstance(data, dict):
        result: dict[str, object] = {}
        for k, v in data.items():
            key_lower = str(k).lower()
            if any(part in key_lower for part in sensitive_key_parts):
                result[k] = "[REDACTED]"
            else:
                result[k] = redact_dict(v)
        return result
    if isinstance(data, list):
        return [redact_dict(item) for item in data]
    if isinstance(data, str):
        return redact_secrets(data, max_len=512)
    return data
