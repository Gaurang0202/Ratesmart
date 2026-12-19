from __future__ import annotations

# ═══════════════════════════════════════════════════════════════
# app/routes/v1/admin.py
# ═══════════════════════════════════════════════════════════════
from uuid import UUID

from fastapi import APIRouter, Query, Request
from sqlalchemy import func as sa_func, select, update

from app.core.rate_limiter import limiter
from app.dependencies import CurrentAdmin, DB
from app.models.product import Product
from app.models.review import Review
from app.models.user import AuditLog, User, UserRole
from app.schemas.auth import UserPublic
from app.schemas.product import ProductOut, ReviewOut

admin_router = APIRouter(prefix="/admin", tags=["Admin"])


@admin_router.get("/stats")
@limiter.limit("100/hour")
async def admin_stats(request: Request, db: DB, current_admin: CurrentAdmin) -> dict:
    total_users = (await db.execute(select(sa_func.count(User.id)).where(User.deleted_at.is_(None)))).scalar()
    total_products = (await db.execute(select(sa_func.count(Product.id)).where(Product.deleted_at.is_(None)))).scalar()
    total_reviews = (await db.execute(select(sa_func.count(Review.id)).where(Review.deleted_at.is_(None)))).scalar()
    flagged_reviews = (await db.execute(select(sa_func.count(Review.id)).where(Review.is_flagged.is_(True), Review.deleted_at.is_(None)))).scalar()
    avg_trust = (await db.execute(select(sa_func.avg(Product.trust_score)).where(Product.deleted_at.is_(None)))).scalar()

    return {
        "total_users": total_users or 0,
        "total_products": total_products or 0,
        "total_reviews": total_reviews or 0,
        "flagged_reviews": flagged_reviews or 0,
        "average_trust_score": round(float(avg_trust or 0), 2),
    }


@admin_router.get("/users", response_model=list[UserPublic])
async def list_users(
    db: DB,
    current_admin: CurrentAdmin,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    search: str | None = None,
) -> list[UserPublic]:
    query = select(User).where(User.deleted_at.is_(None))
    if search:
        query = query.where(User.email.ilike(f"%{search}%"))
    query = query.order_by(User.created_at.desc()).limit(limit).offset(offset)
    result = await db.execute(query)
    users = result.scalars().all()
    return [UserPublic.model_validate(u) for u in users]


@admin_router.patch("/users/{user_id}/suspend")
async def suspend_user(
    user_id: UUID, db: DB, current_admin: CurrentAdmin
) -> dict:
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        from app.core.exceptions import NotFoundError
        raise NotFoundError("User not found.")
    user.is_active = not user.is_active
    db.add(AuditLog(user_id=current_admin.id, action=f"{'suspend' if not user.is_active else 'unsuspend'}_user", payload=str(user_id)))
    await db.commit()
    return {"is_active": user.is_active}


@admin_router.patch("/users/{user_id}/toggle-admin")
async def toggle_admin(user_id: UUID, db: DB, current_admin: CurrentAdmin) -> dict:
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        from app.core.exceptions import NotFoundError
        raise NotFoundError("User not found.")
    user.role = UserRole.ADMIN if user.role == UserRole.USER else UserRole.USER
    db.add(AuditLog(user_id=current_admin.id, action="toggle_admin", payload=str(user_id)))
    await db.commit()
    return {"role": user.role.value}


@admin_router.get("/reviews/flagged", response_model=list[ReviewOut])
async def get_flagged_reviews(
    db: DB,
    current_admin: CurrentAdmin,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> list[ReviewOut]:
    result = await db.execute(
        select(Review)
        .where(Review.is_flagged.is_(True), Review.deleted_at.is_(None))
        .order_by(Review.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    reviews = result.scalars().all()
    return [ReviewOut.model_validate(r) for r in reviews]


@admin_router.patch("/reviews/{review_id}/hide")
async def hide_review(review_id: UUID, db: DB, current_admin: CurrentAdmin) -> dict:
    result = await db.execute(select(Review).where(Review.id == review_id))
    review = result.scalar_one_or_none()
    if review is None:
        from app.core.exceptions import NotFoundError
        raise NotFoundError("Review not found.")
    review.is_hidden = not review.is_hidden
    db.add(AuditLog(user_id=current_admin.id, action="hide_review", payload=str(review_id)))
    await db.commit()
    return {"is_hidden": review.is_hidden}


@admin_router.get("/top-products", response_model=list[ProductOut])
async def get_top_products(
    db: DB,
    current_admin: CurrentAdmin,
    limit: int = Query(20, ge=1, le=100),
) -> list[ProductOut]:
    from sqlalchemy import desc
    result = await db.execute(
        select(Product)
        .where(Product.deleted_at.is_(None))
        .order_by(desc(Product.view_count))
        .limit(limit)
    )
    products = result.scalars().all()
    return [ProductOut.model_validate(p) for p in products]


# ═══════════════════════════════════════════════════════════════
# app/routes/v1/search.py
# ═══════════════════════════════════════════════════════════════

search_router = APIRouter(prefix="/search", tags=["Search"])

import redis.asyncio as aioredis
from app.core.config import settings


@search_router.get("/suggestions")
@limiter.limit("30/minute")
async def get_search_suggestions(
    request: Request,
    q: str = Query(..., min_length=1, max_length=100),
    limit: int = Query(8, ge=1, le=20),
    db: DB = None,
) -> dict:
    """Return cached search suggestions from Redis or DB."""
    suggestions = []
    try:
        redis = aioredis.from_url(settings.REDIS_URL, decode_responses=True)
        cache_key = f"suggestions:{q.lower()}"
        cached = await redis.get(cache_key)
        if cached:
            import json
            suggestions = json.loads(cached)
        else:
            from sqlalchemy import select
            result = await db.execute(
                select(Product.name)
                .where(Product.name.ilike(f"%{q}%"), Product.is_active.is_(True))
                .limit(limit)
            )
            suggestions = [row[0] for row in result.fetchall()]
            import json
            await redis.setex(cache_key, 300, json.dumps(suggestions))
        await redis.aclose()
    except Exception:
        pass

    return {"suggestions": suggestions[:limit]}


@search_router.get("/categories")
async def get_categories(db: DB) -> dict:
    from app.models.product import Category
    result = await db.execute(select(Category).order_by(Category.name))
    cats = result.scalars().all()
    return {
        "categories": [
            {"id": str(c.id), "name": c.name, "slug": c.slug, "icon": c.icon}
            for c in cats
        ]
    }
