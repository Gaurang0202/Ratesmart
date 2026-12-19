from __future__ import annotations

import asyncio
import logging

from app.tasks.scraping_tasks import celery_app

logger = logging.getLogger(__name__)


@celery_app.task(name="app.tasks.ml_training_tasks.recompute_all_trust_scores")
def recompute_all_trust_scores():
    """Recompute trust scores for all active products."""
    asyncio.run(_recompute_all())


async def _recompute_all():
    from app.core.database import AsyncSessionLocal
    from app.models.product import Product
    from app.services.trust_score_service import TrustScoreService
    from sqlalchemy import select

    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(Product.id).where(Product.is_active.is_(True), Product.deleted_at.is_(None))
        )
        product_ids = [row[0] for row in result.fetchall()]

    logger.info("Recomputing trust scores for %d products...", len(product_ids))
    processed = 0

    for pid in product_ids:
        try:
            async with AsyncSessionLocal() as db:
                await TrustScoreService.recompute_for_product(pid, db)
            processed += 1
        except Exception as exc:
            logger.error("Failed to recompute trust for product %s: %s", pid, exc)

    logger.info("Trust score recompute complete: %d/%d", processed, len(product_ids))


@celery_app.task(name="app.tasks.scraping_tasks.scrape_all_products")
def scrape_all_products():
    """Scrape prices for all active products."""
    asyncio.run(_scrape_all())


async def _scrape_all():
    from app.core.database import AsyncSessionLocal
    from app.models.product import Product
    from app.services.scraping_service import update_product_prices
    from sqlalchemy import select

    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(Product.id, Product.name, Product.base_price)
            .where(Product.is_active.is_(True), Product.deleted_at.is_(None))
            .limit(100)
        )
        products = result.fetchall()

    logger.info("Scraping prices for %d products", len(products))
    for pid, name, price in products:
        try:
            async with AsyncSessionLocal() as db:
                await update_product_prices(pid, name, price, db)
        except Exception as exc:
            logger.error("Failed to scrape product %s: %s", pid, exc)
