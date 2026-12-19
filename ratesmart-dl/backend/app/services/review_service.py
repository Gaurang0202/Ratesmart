from __future__ import annotations

import logging
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError
from app.ml_models.sentiment_pipeline import (
    analyze_sentiment,
    get_fake_explanation,
    predict_fake_probability,
)
from app.models.review import Review
from app.models.user import User
from app.schemas.product import FakeScoreResponse, ReviewCreate, ReviewOut, ReviewUpdate
from app.services.trust_score_service import TrustScoreService

logger = logging.getLogger(__name__)


class ReviewService:

    @staticmethod
    async def create(
        data: ReviewCreate, user_id: UUID, db: AsyncSession
    ) -> Review:
        # Idempotency check
        if data.idempotency_key:
            existing = await db.execute(
                select(Review).where(Review.idempotency_key == data.idempotency_key)
            )
            if existing.scalar_one_or_none():
                raise ConflictError("Review with this idempotency key already exists.")

        # One review per user per product
        dup_check = await db.execute(
            select(Review).where(
                Review.user_id == user_id,
                Review.product_id == data.product_id,
                Review.deleted_at.is_(None),
            )
        )
        if dup_check.scalar_one_or_none():
            raise ConflictError("You have already reviewed this product.")

        review = Review(
            user_id=user_id,
            product_id=data.product_id,
            rating=data.rating,
            title=data.title,
            content=data.content,
            idempotency_key=data.idempotency_key,
        )
        db.add(review)
        await db.commit()
        await db.refresh(review)

        logger.info("Review %s created by user %s", review.id, user_id)
        return review

    @staticmethod
    async def run_ml_analysis(review_id: UUID, db: AsyncSession) -> None:
        """Run sentiment + fake detection. Called as background task."""
        result = await db.execute(select(Review).where(Review.id == review_id))
        review = result.scalar_one_or_none()
        if review is None:
            return

        # Sentiment
        label, score = analyze_sentiment(review.content)
        review.sentiment_label = label
        review.sentiment_score = score

        # Fake detection
        fake_prob = predict_fake_probability(
            content=review.content,
            rating=review.rating,
        )
        review.fake_probability = fake_prob
        review.is_flagged = fake_prob >= settings.FAKE_REVIEW_THRESHOLD

        await db.commit()

        # Recompute product trust score
        await TrustScoreService.recompute_for_product(review.product_id, db)
        logger.info("ML analysis completed for review %s", review_id)

    @staticmethod
    async def get_product_reviews(
        product_id: UUID, db: AsyncSession, limit: int = 20, offset: int = 0
    ) -> list[ReviewOut]:
        result = await db.execute(
            select(Review)
            .where(
                Review.product_id == product_id,
                Review.deleted_at.is_(None),
                Review.is_hidden.is_(False),
            )
            .options(selectinload(Review.user))
            .order_by(Review.created_at.desc())
            .limit(limit)
            .offset(offset)
        )
        reviews = result.scalars().all()
        out = []
        for r in reviews:
            row = ReviewOut.model_validate(r)
            if r.user:
                row.user_name = r.user.full_name
                row.user_avatar = r.user.avatar_url
            out.append(row)
        return out

    @staticmethod
    async def update(
        review_id: UUID, user_id: UUID, data: ReviewUpdate, db: AsyncSession
    ) -> Review:
        result = await db.execute(
            select(Review).where(Review.id == review_id, Review.deleted_at.is_(None))
        )
        review = result.scalar_one_or_none()
        if review is None:
            raise NotFoundError("Review not found.")
        if review.user_id != user_id:
            raise ForbiddenError("You can only edit your own reviews.")

        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(review, field, value)

        await db.commit()
        await db.refresh(review)
        return review

    @staticmethod
    async def soft_delete(review_id: UUID, user_id: UUID, db: AsyncSession, is_admin: bool = False) -> None:
        result = await db.execute(
            select(Review).where(Review.id == review_id, Review.deleted_at.is_(None))
        )
        review = result.scalar_one_or_none()
        if review is None:
            raise NotFoundError("Review not found.")
        if not is_admin and review.user_id != user_id:
            raise ForbiddenError("You can only delete your own reviews.")

        review.deleted_at = datetime.now(UTC)
        await db.commit()

    @staticmethod
    async def get_fake_score(review_id: UUID, db: AsyncSession) -> FakeScoreResponse:
        result = await db.execute(select(Review).where(Review.id == review_id))
        review = result.scalar_one_or_none()
        if review is None:
            raise NotFoundError("Review not found.")

        return FakeScoreResponse(
            review_id=review_id,
            fake_probability=review.fake_probability,
            is_flagged=review.is_flagged,
            explanation=get_fake_explanation(review.fake_probability),
        )
