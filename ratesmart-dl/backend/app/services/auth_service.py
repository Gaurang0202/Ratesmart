from __future__ import annotations

import json
import logging
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import (
    AccountLockedError,
    ConflictError,
    NotFoundError,
    UnauthorizedError,
)
from app.core.security import (
    create_access_token,
    create_refresh_token,
    hash_password,
    validate_password_strength,
    verify_password,
    verify_password_reset_token,
)
from app.models.user import AuditLog, RefreshToken, User, UserRole
from app.schemas.auth import RegisterRequest, TokenResponse, UserPublic

logger = logging.getLogger(__name__)


class AuthService:

    @staticmethod
    async def register(data: RegisterRequest, db: AsyncSession, ip: str = "") -> UserPublic:
        # Check duplicate email
        existing = await db.execute(select(User).where(User.email == data.email))
        if existing.scalar_one_or_none():
            raise ConflictError("An account with this email already exists.")

        hashed = validate_password_strength(data.password)

        user = User(
            email=data.email,
            hashed_password=hashed,
            full_name=data.full_name,
            role=UserRole.USER,
        )
        db.add(user)
        await db.flush()

        # Audit
        db.add(AuditLog(user_id=user.id, action="register", ip_address=ip))
        await db.commit()
        await db.refresh(user)

        logger.info("New user registered: %s", user.email)
        return UserPublic.model_validate(user)

    @staticmethod
    async def login(
        email: str, password: str, db: AsyncSession, ip: str = ""
    ) -> tuple[TokenResponse, str]:
        """Returns (TokenResponse, refresh_token_string)."""
        result = await db.execute(
            select(User).where(User.email == email, User.deleted_at.is_(None))
        )
        user = result.scalar_one_or_none()

        if user is None:
            # Timing-safe: still verify a dummy hash to prevent timing attacks
            verify_password("dummy", "$2b$12$" + "x" * 53)
            db.add(AuditLog(action="login_failed_no_user", ip_address=ip))
            await db.commit()
            raise UnauthorizedError("Invalid email or password.")

        if user.is_locked:
            raise AccountLockedError(
                f"Account locked. Try again after {user.locked_until.strftime('%H:%M UTC')}."
            )

        if not verify_password(password, user.hashed_password):
            user.failed_login_attempts += 1
            if user.failed_login_attempts >= settings.MAX_LOGIN_ATTEMPTS:
                user.locked_until = datetime.now(UTC) + timedelta(
                    minutes=settings.LOCKOUT_DURATION_MINUTES
                )
                logger.warning("Account locked due to brute-force: %s", email)
            db.add(AuditLog(user_id=user.id, action="login_failed_wrong_pw", ip_address=ip))
            await db.commit()
            raise UnauthorizedError("Invalid email or password.")

        # Successful login: reset lockout
        user.failed_login_attempts = 0
        user.locked_until = None
        user.last_login_at = datetime.now(UTC)

        # Create tokens
        refresh_token_str, jti = create_refresh_token(str(user.id), user.role.value)
        access_token = create_access_token(str(user.id), user.role.value)

        # Persist refresh token
        db_refresh = RefreshToken(
            jti=jti,
            user_id=user.id,
            expires_at=datetime.now(UTC) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        )
        db.add(db_refresh)
        db.add(AuditLog(user_id=user.id, action="login_success", ip_address=ip))
        await db.commit()

        token_resp = TokenResponse(
            access_token=access_token,
            expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        )
        return token_resp, refresh_token_str

    @staticmethod
    async def refresh_tokens(
        refresh_token_str: str, db: AsyncSession
    ) -> tuple[TokenResponse, str]:
        """Rotates refresh token. Returns (TokenResponse, new_refresh_token)."""
        from app.core.security import decode_refresh_token
        from jose import JWTError

        try:
            payload = decode_refresh_token(refresh_token_str)
        except JWTError:
            raise UnauthorizedError("Invalid or expired refresh token.")

        if payload.get("type") != "refresh":
            raise UnauthorizedError("Invalid token type.")

        jti = payload.get("jti")
        user_id_str = payload.get("sub")

        result = await db.execute(
            select(RefreshToken).where(RefreshToken.jti == jti)
        )
        db_token = result.scalar_one_or_none()

        if db_token is None or db_token.revoked:
            raise UnauthorizedError("Refresh token has been revoked.")

        if db_token.expires_at < datetime.now(UTC):
            raise UnauthorizedError("Refresh token has expired.")

        # Revoke old token
        db_token.revoked = True

        # Get user
        user_result = await db.execute(
            select(User).where(User.id == UUID(user_id_str), User.is_active.is_(True))
        )
        user = user_result.scalar_one_or_none()
        if user is None:
            raise UnauthorizedError("User not found.")

        # Issue new pair
        new_refresh_str, new_jti = create_refresh_token(str(user.id), user.role.value)
        new_access = create_access_token(str(user.id), user.role.value)

        new_db_token = RefreshToken(
            jti=new_jti,
            user_id=user.id,
            expires_at=datetime.now(UTC) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        )
        db.add(new_db_token)
        db.add(AuditLog(user_id=user.id, action="token_refresh"))
        await db.commit()

        return (
            TokenResponse(access_token=new_access, expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60),
            new_refresh_str,
        )

    @staticmethod
    async def logout(refresh_token_str: str, db: AsyncSession, user_id: UUID) -> None:
        from app.core.security import decode_refresh_token
        from jose import JWTError

        try:
            payload = decode_refresh_token(refresh_token_str)
            jti = payload.get("jti")
            result = await db.execute(select(RefreshToken).where(RefreshToken.jti == jti))
            token = result.scalar_one_or_none()
            if token:
                token.revoked = True
        except JWTError:
            pass  # Already invalid, nothing to do

        db.add(AuditLog(user_id=user_id, action="logout"))
        await db.commit()

    @staticmethod
    async def reset_password(token: str, new_password: str, db: AsyncSession) -> None:
        email = verify_password_reset_token(token)
        if not email:
            raise UnauthorizedError("Invalid or expired password reset token.")

        result = await db.execute(select(User).where(User.email == email))
        user = result.scalar_one_or_none()
        if user is None:
            raise NotFoundError("User not found.")

        user.hashed_password = validate_password_strength(new_password)
        user.failed_login_attempts = 0
        user.locked_until = None

        # Revoke all refresh tokens
        await db.execute(
            update(RefreshToken)
            .where(RefreshToken.user_id == user.id, RefreshToken.revoked.is_(False))
            .values(revoked=True)
        )
        db.add(AuditLog(user_id=user.id, action="password_reset"))
        await db.commit()
