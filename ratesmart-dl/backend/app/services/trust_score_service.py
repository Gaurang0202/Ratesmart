from __future__ import annotations

import logging
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.product import Product
from app.models.review import Review

logger = logging.getLogger(__name__)

# Trust score weights
W_AUTHENTICITY = 0.4
W_SENTIMENT = 0.3
W_SELLER = 0.2
W_VOLUME = 0.1

MAX_REVIEWS_FOR_FULL_VOLUME = 100  # 100+ reviews → max volume score


def compute_volume_factor(review_count: int) -> float:
    """Logarithmic scaling so a product with 1 review doesn't score 0."""
    if review_count == 0:
        return 0.0
    import math
    return min(1.0, math.log(review_count + 1) / math.log(MAX_REVIEWS_FOR_FULL_VOLUME + 1))


def compute_trust_score(
    fake_probability: float,
    sentiment_score: float,  # 0-1 (1 = all positive)
    seller_reliability: float,  # 0-1
    review_count: int,
) -> float:
    """
    trust_score = (
        0.4 × (1 - fake_probability)
        + 0.3 × sentiment_score
        + 0.2 × seller_reliability
        + 0.1 × volume_factor
    ) × 100
    """
    volume_factor = compute_volume_factor(review_count)
    raw = (
        W_AUTHENTICITY * (1.0 - fake_probability)
        + W_SENTIMENT * sentiment_score
        + W_SELLER * seller_reliability
        + W_VOLUME * volume_factor
    )
    score = round(min(100.0, max(0.0, raw * 100)), 2)
    return score


class TrustScoreService:

    @staticmethod
    async def recompute_for_product(product_id: UUID, db: AsyncSession) -> float:
        """Recompute and persist trust score for a product."""
        result = await db.execute(
            select(Product).where(Product.id == product_id)
        )
        product = result.scalar_one_or_none()
        if product is None:
            logger.warning("Product %s not found for trust score update", product_id)
            return 50.0

        # Get all non-deleted, non-hidden reviews
        reviews_result = await db.execute(
            select(Review).where(
                Review.product_id == product_id,
                Review.deleted_at.is_(None),
                Review.is_hidden.is_(False),
            )
        )
        reviews = reviews_result.scalars().all()

        if not reviews:
            product.trust_score = 50.0
            product.trust_score_updated_at = datetime.now(UTC)
            await db.commit()
            return 50.0

        review_count = len(reviews)

        # Aggregate fake probability
        fake_probs = [r.fake_probability for r in reviews]
        avg_fake_prob = sum(fake_probs) / review_count

        # Aggregate sentiment (convert POSITIVE → 1, NEGATIVE → 0, NEUTRAL → 0.5)
        sentiment_map = {"POSITIVE": 1.0, "NEGATIVE": 0.0, "NEUTRAL": 0.5}
        sentiment_scores = [
            sentiment_map.get(r.sentiment_label or "NEUTRAL", 0.5)
            for r in reviews
        ]
        avg_sentiment = sum(sentiment_scores) / len(sentiment_scores)

        # Seller reliability — simplified heuristic based on rating consistency
        ratings = [r.rating for r in reviews]
        avg_rating = sum(ratings) / review_count
        seller_reliability = avg_rating / 5.0  # 0-1

        score = compute_trust_score(avg_fake_prob, avg_sentiment, seller_reliability, review_count)

        # Update product
        product.trust_score = score
        product.fake_review_probability = avg_fake_prob
        product.sentiment_score = avg_sentiment
        product.average_rating = round(avg_rating, 2)
        product.review_count = review_count
        product.trust_score_updated_at = datetime.now(UTC)

        await db.commit()
        logger.info("Trust score for product %s: %.2f", product_id, score)
        return score
