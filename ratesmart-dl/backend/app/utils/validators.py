from __future__ import annotations

import re

PASSWORD_PATTERN = re.compile(
    r"^(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':\"\\|,.<>\/?]).{8,128}$"
)
NAME_PATTERN = re.compile(r"^[a-zA-Z\s'\-\.]{2,100}$")
EMAIL_PATTERN = re.compile(r"^[a-zA-Z0-9_.+\-]+@[a-zA-Z0-9\-]+\.[a-zA-Z0-9\-.]+$")
SAFE_STRING_PATTERN = re.compile(r"^[a-zA-Z0-9\s\-_.,!?'\"()]+$")


def validate_password(password: str) -> str:
    """Validate password strength. Returns the password if valid, raises ValueError if not."""
    if not PASSWORD_PATTERN.match(password):
        raise ValueError(
            "Password must be 8–128 characters and include at least one uppercase letter, "
            "one digit, and one special character."
        )
    return password


def validate_name(name: str) -> str:
    """Validate human name format."""
    name = name.strip()
    if not NAME_PATTERN.match(name):
        raise ValueError("Name may only contain letters, spaces, hyphens, and apostrophes.")
    return name


def validate_email(email: str) -> str:
    """Normalize and validate email format."""
    email = email.lower().strip()
    if not EMAIL_PATTERN.match(email):
        raise ValueError("Invalid email address format.")
    return email


def validate_review_content(content: str) -> str:
    """Ensure review content is non-empty and within length limits."""
    content = content.strip()
    if len(content) < 10:
        raise ValueError("Review must be at least 10 characters long.")
    if len(content) > 5000:
        raise ValueError("Review must be at most 5000 characters long.")
    return content
