from __future__ import annotations

import re
import uuid
import warnings
from datetime import UTC, datetime, timedelta
from typing import Any

from jose import JWTError, jwt
from passlib.context import CryptContext

from app.core.config import settings

# ── Password hashing ──────────────────────────────────────────────────────────
# bcrypt 4.x ships 3.13 wheels. passlib wraps it — set rounds via CryptContext.
# NOTE: bcrypt 4.x dropped the deprecated `__about__` module; passlib 1.7.4
#       hits a version-check warning on import. Suppress it cleanly:
import warnings
warnings.filterwarnings("ignore", message=".*bcrypt.*", category=UserWarning)

_pwd_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto",
    bcrypt__rounds=settings.BCRYPT_ROUNDS,
)

_PASSWORD_PATTERN = re.compile(
    r"^(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':\"\\|,.<>\/?]).{8,128}$"
)


def verify_password(plain: str, hashed: str) -> bool:
    return _pwd_context.verify(plain, hashed)


def hash_password(plain: str) -> str:
    return _pwd_context.hash(plain)


def validate_password_strength(password: str) -> str:
    """Validate password meets policy; return hashed if valid, raise ValueError if not."""
    if not _PASSWORD_PATTERN.match(password):
        raise ValueError(
            "Password must be 8–128 chars and include at least one uppercase letter, "
            "one digit, and one special character."
        )
    return hash_password(password)


# ── JWT ───────────────────────────────────────────────────────────────────────

def _create_token(
    subject: str,
    token_type: str,
    role: str,
    jti: str,
    expires_delta: timedelta,
    secret: str,
) -> str:
    now = datetime.now(UTC)
    payload: dict[str, Any] = {
        "sub": subject,
        "type": token_type,
        "role": role,
        "jti": jti,
        "iat": now,
        "exp": now + expires_delta,
    }
    return jwt.encode(payload, secret, algorithm=settings.ALGORITHM)


def create_access_token(user_id: str, role: str, jti: str | None = None) -> str:
    return _create_token(
        subject=user_id,
        token_type="access",
        role=role,
        jti=jti or str(uuid.uuid4()),
        expires_delta=timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
        secret=settings.SECRET_KEY,
    )


def create_refresh_token(user_id: str, role: str) -> tuple[str, str]:
    """Returns (token, jti)."""
    jti = str(uuid.uuid4())
    token = _create_token(
        subject=user_id,
        token_type="refresh",
        role=role,
        jti=jti,
        expires_delta=timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        secret=settings.REFRESH_SECRET_KEY,
    )
    return token, jti


def decode_access_token(token: str) -> dict[str, Any]:
    return jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])


def decode_refresh_token(token: str) -> dict[str, Any]:
    return jwt.decode(token, settings.REFRESH_SECRET_KEY, algorithms=[settings.ALGORITHM])


def safe_decode_access_token(token: str) -> dict[str, Any] | None:
    try:
        return decode_access_token(token)
    except JWTError:
        return None


# ── Helpers ───────────────────────────────────────────────────────────────────

def generate_password_reset_token(email: str) -> str:
    expire = datetime.now(UTC) + timedelta(hours=1)
    payload = {"sub": email, "exp": expire, "type": "password_reset"}
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def verify_password_reset_token(token: str) -> str | None:
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        if payload.get("type") != "password_reset":
            return None
        return payload.get("sub")
    except JWTError:
        return None
