from __future__ import annotations

import asyncio
import contextlib
import logging
from typing import AsyncGenerator

from sqlalchemy import event, text
from sqlalchemy.exc import DBAPIError, OperationalError
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase, MappedColumn
from sqlalchemy.pool import NullPool

from app.core.config import settings

logger = logging.getLogger(__name__)

# ── Engine ────────────────────────────────────────────────────────────────────

def _build_engine(url: str, *, testing: bool = False) -> AsyncEngine:
    kwargs: dict = {
        "echo": settings.DEBUG,
        "pool_pre_ping": True,
    }
    if testing:
        kwargs["poolclass"] = NullPool
    else:
        kwargs.update(
            {
                "pool_size": settings.DB_POOL_SIZE,
                "max_overflow": settings.DB_MAX_OVERFLOW,
                "pool_timeout": settings.DB_POOL_TIMEOUT,
                "pool_recycle": settings.DB_POOL_RECYCLE,
            }
        )
    return create_async_engine(url, **kwargs)


engine: AsyncEngine = _build_engine(settings.DATABASE_URL)

AsyncSessionLocal: async_sessionmaker[AsyncSession] = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False,
)


# ── Base Model ────────────────────────────────────────────────────────────────

class Base(DeclarativeBase):
    pass


# ── Session dependency with retry ─────────────────────────────────────────────

_RETRY_EXCEPTIONS = (OperationalError,)
_MAX_RETRIES = 3
_RETRY_BACKOFF_BASE = 0.5  # seconds


async def _get_session_with_retry() -> AsyncGenerator[AsyncSession, None]:
    """Yields a session, retrying on transient DB errors with exponential backoff."""
    for attempt in range(1, _MAX_RETRIES + 1):
        async with AsyncSessionLocal() as session:
            try:
                yield session
                await session.commit()
                return
            except _RETRY_EXCEPTIONS as exc:
                await session.rollback()
                if attempt == _MAX_RETRIES:
                    logger.error("DB operation failed after %d retries: %s", _MAX_RETRIES, exc)
                    raise
                wait = _RETRY_BACKOFF_BASE * (2 ** (attempt - 1))
                logger.warning("Transient DB error (attempt %d/%d), retrying in %.1fs: %s", attempt, _MAX_RETRIES, wait, exc)
                await asyncio.sleep(wait)
            except Exception:
                await session.rollback()
                raise


@contextlib.asynccontextmanager
async def get_db_context() -> AsyncGenerator[AsyncSession, None]:
    """Context manager for use outside FastAPI dependency injection."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency — yields a managed async DB session."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


# ── Health check ──────────────────────────────────────────────────────────────

async def check_db_health() -> bool:
    try:
        async with AsyncSessionLocal() as session:
            await session.execute(text("SELECT 1"))
        return True
    except Exception as exc:
        logger.error("DB health check failed: %s", exc)
        return False


# ── Graceful shutdown ─────────────────────────────────────────────────────────

async def close_db() -> None:
    await engine.dispose()
    logger.info("Database connections closed.")
