from __future__ import annotations

import asyncio
import logging
from uuid import UUID

from app.tasks.celery_app import celery_app

logger = logging.getLogger(__name__)


@celery_app.task(
    name="app.tasks.scraping_tasks.scrape_all_products",
    bind=True,
    max_retries=3,
    default_retry_delay=60,
    soft_time_limit=3600,
)
def scrape_all_products(self) -> dict:
    """Periodically scrape prices for all active products (runs every 6h via beat)."""
    try:
        return asyncio.run(_scrape_all())
    except Exception as exc:
        logger.error("Scraping task failed: %s", exc)
        raise self.retry(exc=exc)


async def _scrape_all() -> dict:
    from sqlalchemy import select
    from app.core.database import AsyncSessionLocal
    from app.models.product import Product
    from app.services.scraping_service import update_product_prices

    updated, failed = 0, 0
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(Product)
            .where(Product.is_active.is_(True), Product.deleted_at.is_(None))
            .limit(200)
        )
        products = result.scalars().all()
        for product in products:
            try:
                await update_product_prices(product.id, product.name, product.base_price, session)
                updated += 1
                await asyncio.sleep(0.5)
            except Exception as exc:
                logger.warning("Failed to scrape %s: %s", product.id, exc)
                failed += 1

    logger.info("Scraping complete: %d updated, %d failed", updated, failed)
    return {"updated": updated, "failed": failed}


@celery_app.task(name="app.tasks.scraping_tasks.scrape_single_product")
def scrape_single_product(product_id: str, product_name: str, base_price: float) -> dict:
    """Triggered on product creation to immediately populate price history."""
    async def _run():
        from app.core.database import AsyncSessionLocal
        from app.services.scraping_service import update_product_prices
        async with AsyncSessionLocal() as session:
            await update_product_prices(UUID(product_id), product_name, base_price, session)
        return {"status": "ok", "product_id": product_id}

    asyncio.run(_run())
    return {"status": "ok"}
