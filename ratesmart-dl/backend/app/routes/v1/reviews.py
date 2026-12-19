from __future__ import annotations

# ═══════════════════════════════════════════════════════════════
# app/routes/v1/reviews.py
# ═══════════════════════════════════════════════════════════════
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Query, Request

from app.core.rate_limiter import limiter
from app.dependencies import CurrentAdmin, CurrentUser, DB
from app.schemas.product import FakeScoreResponse, ReviewCreate, ReviewOut, ReviewUpdate
from app.services.review_service import ReviewService

reviews_router = APIRouter(prefix="/reviews", tags=["Reviews"])


@reviews_router.get("/product/{product_id}", response_model=list[ReviewOut])
async def get_product_reviews(
    product_id: UUID,
    db: DB,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
) -> list[ReviewOut]:
    return await ReviewService.get_product_reviews(product_id, db, limit=limit, offset=offset)


@reviews_router.post("/", response_model=ReviewOut, status_code=201)
@limiter.limit("10/minute")
async def create_review(
    request: Request,
    data: ReviewCreate,
    db: DB,
    current_user: CurrentUser,
    background_tasks: BackgroundTasks,
) -> ReviewOut:
    review = await ReviewService.create(data, current_user.id, db)
    background_tasks.add_task(ReviewService.run_ml_analysis, review.id, db)
    return ReviewOut.model_validate(review)


@reviews_router.patch("/{review_id}", response_model=ReviewOut)
@limiter.limit("10/minute")
async def update_review(
    request: Request,
    review_id: UUID,
    data: ReviewUpdate,
    db: DB,
    current_user: CurrentUser,
    background_tasks: BackgroundTasks,
) -> ReviewOut:
    review = await ReviewService.update(review_id, current_user.id, data, db)
    background_tasks.add_task(ReviewService.run_ml_analysis, review.id, db)
    return ReviewOut.model_validate(review)


@reviews_router.delete("/{review_id}", status_code=204)
async def delete_review(
    review_id: UUID,
    db: DB,
    current_user: CurrentUser,
) -> None:
    await ReviewService.soft_delete(review_id, current_user.id, db)


@reviews_router.get("/{review_id}/fake-score", response_model=FakeScoreResponse)
async def get_fake_score(review_id: UUID, db: DB) -> FakeScoreResponse:
    return await ReviewService.get_fake_score(review_id, db)


@reviews_router.delete("/admin/{review_id}", status_code=204)
async def admin_delete_review(
    review_id: UUID,
    db: DB,
    current_admin: CurrentAdmin,
) -> None:
    await ReviewService.soft_delete(review_id, current_admin.id, db, is_admin=True)


# ═══════════════════════════════════════════════════════════════
# app/routes/v1/recommendations.py
# ═══════════════════════════════════════════════════════════════

recommendations_router = APIRouter(prefix="/recommendations", tags=["Recommendations"])

from app.dependencies import OptionalUser
from app.ml_models.ncf_recommender import RecommendationService


@recommendations_router.get("/")
async def get_recommendations(
    db: DB,
    current_user: OptionalUser = None,
    product_id: UUID | None = None,
    limit: int = Query(10, ge=1, le=50),
) -> dict:
    user_id = current_user.id if current_user else None
    recs = await RecommendationService.get_recommendations(user_id, product_id, db, limit=limit)
    return {"recommendations": recs}


@recommendations_router.post("/{product_id}/click", status_code=204)
async def log_recommendation_click(
    product_id: UUID,
    db: DB,
    current_user: CurrentUser,
) -> None:
    await RecommendationService.log_click(current_user.id, product_id, db)


# ═══════════════════════════════════════════════════════════════
# app/routes/v1/dashboard.py
# ═══════════════════════════════════════════════════════════════

dashboard_router = APIRouter(prefix="/dashboard", tags=["Dashboard"])

from sqlalchemy import select, desc, func as sa_func
from app.models.product import Product, user_favorites
from app.models.review import Review


@dashboard_router.get("/my-reviews", response_model=list[ReviewOut])
async def get_my_reviews(
    db: DB,
    current_user: CurrentUser,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
) -> list[ReviewOut]:
    result = await db.execute(
        select(Review)
        .where(Review.user_id == current_user.id, Review.deleted_at.is_(None))
        .order_by(Review.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    reviews = result.scalars().all()
    return [ReviewOut.model_validate(r) for r in reviews]


@dashboard_router.get("/favorites")
async def get_favorites(
    db: DB,
    current_user: CurrentUser,
    limit: int = Query(20, ge=1, le=100),
) -> dict:
    from app.schemas.product import ProductOut
    result = await db.execute(
        select(Product)
        .join(user_favorites, Product.id == user_favorites.c.product_id)
        .where(user_favorites.c.user_id == current_user.id, Product.deleted_at.is_(None))
        .order_by(user_favorites.c.created_at.desc())
        .limit(limit)
    )
    products = result.scalars().all()
    return {"favorites": [ProductOut.model_validate(p) for p in products]}


@dashboard_router.get("/stats")
async def get_user_stats(db: DB, current_user: CurrentUser) -> dict:
    review_count_result = await db.execute(
        select(sa_func.count(Review.id)).where(
            Review.user_id == current_user.id,
            Review.deleted_at.is_(None),
        )
    )
    review_count = review_count_result.scalar() or 0

    favorites_count_result = await db.execute(
        select(sa_func.count()).where(user_favorites.c.user_id == current_user.id)
    )
    favorites_count = favorites_count_result.scalar() or 0

    return {
        "review_count": review_count,
        "favorites_count": favorites_count,
        "member_since": current_user.created_at.isoformat(),
    }
