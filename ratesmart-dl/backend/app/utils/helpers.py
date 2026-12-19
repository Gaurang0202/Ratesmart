from __future__ import annotations

import hashlib
import re
import uuid
from datetime import UTC, datetime
from typing import Any


def generate_idempotency_key(user_id: str, payload: str) -> str:
    """Deterministic idempotency key from user + payload hash."""
    raw = f"{user_id}:{payload}:{datetime.now(UTC).date()}"
    return hashlib.sha256(raw.encode()).hexdigest()[:64]


def sanitize_string(value: str, max_length: int = 500) -> str:
    """Strip leading/trailing whitespace and truncate."""
    return value.strip()[:max_length]


def slugify(text: str) -> str:
    """Convert text to URL-safe slug."""
    text = text.lower().strip()
    text = re.sub(r"[^\w\s-]", "", text)
    text = re.sub(r"[\s_-]+", "-", text)
    text = re.sub(r"^-+|-+$", "", text)
    return text


def paginate(items: list[Any], page: int, page_size: int) -> dict:
    total = len(items)
    start = (page - 1) * page_size
    end = start + page_size
    return {
        "items": items[start:end],
        "total": total,
        "page": page,
        "page_size": page_size,
        "has_next": end < total,
        "has_prev": page > 1,
    }


def safe_float(value: Any, default: float = 0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def clamp(value: float, minimum: float, maximum: float) -> float:
    return min(max(value, minimum), maximum)


EMAIL_REGEX = re.compile(r"^[a-zA-Z0-9_.+\-]+@[a-zA-Z0-9\-]+\.[a-zA-Z0-9\-.]+$")


def is_valid_email(email: str) -> bool:
    return bool(EMAIL_REGEX.match(email))
