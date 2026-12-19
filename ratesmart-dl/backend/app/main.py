from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import FastAPI
from fastapi.middleware.gzip import GZipMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.core.config import settings
from app.core.database import check_db_health, close_db
from app.core.exceptions import register_exception_handlers
from app.core.logging import RequestLoggingMiddleware, setup_logging
from app.core.middleware import register_middleware
from app.core.rate_limiter import limiter
from app.ml_models.sentiment_pipeline import load_fake_review_model, load_sentiment_model
from app.ml_models.ncf_recommender import load_ncf_model
from app.routes.v1.auth import router as auth_router
from app.routes.v1.products import router as products_router
from app.routes.v1.reviews import (
    reviews_router,
    recommendations_router,
    dashboard_router,
)
from app.routes.v1.admin import admin_router, search_router

logger = logging.getLogger(__name__)

setup_logging()


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Application lifespan: startup → yield → shutdown."""
    logger.info("Starting %s v%s (%s)", settings.APP_NAME, settings.APP_VERSION, settings.ENVIRONMENT)

    # Load ML models (non-blocking — warn if unavailable)
    try:
        load_sentiment_model()
    except Exception as e:
        logger.warning("Sentiment model not loaded: %s", e)

    try:
        load_fake_review_model()
    except Exception as e:
        logger.warning("Fake review model not loaded: %s", e)

    try:
        load_ncf_model()
    except Exception as e:
        logger.warning("NCF model not loaded: %s", e)

    # DB health check
    db_ok = await check_db_health()
    if not db_ok:
        logger.error("Database unreachable on startup!")
    else:
        logger.info("Database connection healthy.")

    yield

    logger.info("Shutting down %s...", settings.APP_NAME)
    await close_db()


def create_application() -> FastAPI:
    app = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        description="AI-powered product rating, recommendation & price comparison platform.",
        docs_url="/docs" if not settings.is_production else None,
        redoc_url="/redoc" if not settings.is_production else None,
        openapi_url="/openapi.json" if not settings.is_production else None,
        lifespan=lifespan,
    )

    # ── Rate limiter ──────────────────────────────────────────────────────────
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

    # ── Middleware ────────────────────────────────────────────────────────────
    register_middleware(app)
    app.add_middleware(RequestLoggingMiddleware)
    app.add_middleware(GZipMiddleware, minimum_size=1000)

    # ── Exception handlers ────────────────────────────────────────────────────
    register_exception_handlers(app)

    # ── Routers ───────────────────────────────────────────────────────────────
    prefix = settings.API_V1_PREFIX
    app.include_router(auth_router, prefix=prefix)
    app.include_router(products_router, prefix=prefix)
    app.include_router(reviews_router, prefix=prefix)
    app.include_router(recommendations_router, prefix=prefix)
    app.include_router(dashboard_router, prefix=prefix)
    app.include_router(admin_router, prefix=prefix)
    app.include_router(search_router, prefix=prefix)

    # ── Health endpoint ───────────────────────────────────────────────────────
    @app.get("/health", tags=["System"])
    async def health_check() -> dict:
        import redis.asyncio as aioredis
        db_ok = await check_db_health()
        redis_ok = False
        try:
            r = aioredis.from_url(settings.REDIS_URL)
            await r.ping()
            await r.aclose()
            redis_ok = True
        except Exception:
            pass
        return {
            "status": "ok" if (db_ok and redis_ok) else "degraded",
            "database": db_ok,
            "redis": redis_ok,
            "version": settings.APP_VERSION,
            "environment": settings.ENVIRONMENT,
        }

    # ── Metrics endpoint ──────────────────────────────────────────────────────
    if settings.ENABLE_METRICS:
        try:
            from prometheus_fastapi_instrumentator import Instrumentator
            Instrumentator().instrument(app).expose(app, endpoint="/metrics")
        except ImportError:
            logger.info("prometheus_fastapi_instrumentator not installed, skipping /metrics")

    return app


app = create_application()
