"""
Celery application and scheduled tasks.
"""
from __future__ import annotations

import asyncio
import logging
from celery import Celery
from celery.schedules import crontab

from app.core.config import settings

logger = logging.getLogger(__name__)

# ── Celery app ─────────────────────────────────────────────────────────────────

celery_app = Celery(
    "ratesmart",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND,
    include=["app.tasks.scraping_tasks", "app.tasks.ml_training_tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    task_acks_late=True,
    worker_prefetch_multiplier=1,
    beat_schedule={
        "scrape-prices-every-6h": {
            "task": "app.tasks.scraping_tasks.scrape_all_products",
            "schedule": crontab(minute=0, hour="*/6"),
        },
        "retrain-fake-model-weekly": {
            "task": "app.tasks.ml_training_tasks.retrain_fake_review_model",
            "schedule": crontab(minute=0, hour=3, day_of_week=0),
        },
    },
)


def run_async(coro):
    """Run an async coroutine from a synchronous Celery task.
    
    Python 3.10+ deprecates get_event_loop() in non-async contexts.
    Python 3.12+ emits DeprecationWarning; 3.14 will remove it.
    asyncio.run() creates a fresh event loop — correct for Celery workers.
    """
    return asyncio.run(coro)
