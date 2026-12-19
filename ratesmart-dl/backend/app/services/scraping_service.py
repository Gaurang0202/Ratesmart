from __future__ import annotations

import asyncio
import logging
import random
from datetime import UTC, datetime
from uuid import UUID

import httpx

from app.core.config import settings
from app.models.price_history import PriceHistory

logger = logging.getLogger(__name__)

MOCK_MARKETPLACES = [
    {"name": "Amazon", "base_url": "https://www.amazon.in"},
    {"name": "Flipkart", "base_url": "https://www.flipkart.com"},
    {"name": "Meesho", "base_url": "https://meesho.com"},
    {"name": "Myntra", "base_url": "https://www.myntra.com"},
]


def _get_random_user_agent() -> str:
    return random.choice(settings.USER_AGENTS)


def _mock_price_for_marketplace(base_price: float, marketplace: str) -> dict:
    """Generate realistic mock price data."""
    variation = random.uniform(0.85, 1.25)
    price = round(base_price * variation, 2)
    shipping = random.choice([0.0, 0.0, 0.0, 49.0, 99.0])
    in_stock = random.random() > 0.1

    return {
        "marketplace": marketplace,
        "price": price,
        "shipping_cost": shipping,
        "currency": "INR",
        "in_stock": in_stock,
    }


async def scrape_product_prices(
    product_id: UUID,
    product_name: str,
    base_price: float,
) -> list[dict]:
    """
    Attempt real scraping; fall back to mock data on failure.
    In production, implement actual BeautifulSoup parsing here.
    """
    results = []

    for marketplace in MOCK_MARKETPLACES:
        try:
            # Real scraping would go here:
            # async with httpx.AsyncClient(headers={"User-Agent": _get_random_user_agent()}, timeout=settings.SCRAPING_TIMEOUT_SECONDS) as client:
            #     response = await client.get(url, follow_redirects=True)
            #     soup = BeautifulSoup(response.text, "html.parser")
            #     price = _extract_price(soup, marketplace["name"])

            # Fallback to mock
            mock = _mock_price_for_marketplace(base_price, marketplace["name"])
            mock["marketplace_url"] = f"{marketplace['base_url']}/search?q={product_name.replace(' ', '+')}"
            results.append(mock)

            # Polite delay
            await asyncio.sleep(random.uniform(0.5, 1.5))

        except Exception as exc:
            logger.warning("Scraping failed for %s on %s: %s", product_name, marketplace["name"], exc)
            results.append(_mock_price_for_marketplace(base_price, marketplace["name"]))

    return results


async def update_product_prices(
    product_id: UUID,
    product_name: str,
    base_price: float,
    db,
) -> None:
    """Scrape prices and store in price_history table."""
    price_data = await scrape_product_prices(product_id, product_name, base_price)
    now = datetime.now(UTC)

    for data in price_data:
        record = PriceHistory(
            product_id=product_id,
            scraped_at=now,
            **data,
        )
        db.add(record)

    await db.commit()
    logger.info("Updated prices for product %s: %d marketplaces", product_id, len(price_data))
