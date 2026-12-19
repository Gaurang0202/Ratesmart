from __future__ import annotations

import json
import logging
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import and_, desc, func, or_, select, text, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import ConflictError, NotFoundError
from app.models.product import Category, Product, user_favorites
from app.models.price_history import PriceHistory
from app.models.review import Review
from app.schemas.product import (
    CursorPaginatedResponse,
    PriceComparisonRow,
    ProductCreate,
    ProductDetail,
    ProductOut,
    ProductSearchParams,
    ProductUpdate,
)

logger = logging.getLogger(__name__)


class ProductService:

    @staticmethod
    async def get_by_id(product_id: UUID, db: AsyncSession) -> Product:
        result = await db.execute(
            select(Product)
            .where(Product.id == product_id, Product.deleted_at.is_(None))
            .options(
                selectinload(Product.category),
                selectinload(Product.price_histories),
            )
        )
        product = result.scalar_one_or_none()
        if product is None:
            raise NotFoundError(f"Product {product_id} not found.")
        return product

    @staticmethod
    async def increment_views(product_id: UUID, db: AsyncSession) -> None:
        await db.execute(
            update(Product)
            .where(Product.id == product_id)
            .values(view_count=Product.view_count + 1)
        )
        await db.commit()

    @staticmethod
    async def search(
        params: ProductSearchParams, db: AsyncSession
    ) -> dict:
        """Cursor-based paginated search with full-text support."""
        conditions = [
            Product.is_active.is_(True),
            Product.deleted_at.is_(None),
        ]

        if params.q:
            # pg_trgm similarity search
            conditions.append(Product.name.ilike(f"%{params.q}%"))

        if params.category:
            result = await db.execute(
                select(Category).where(Category.slug == params.category)
            )
            cat = result.scalar_one_or_none()
            if cat:
                conditions.append(Product.category_id == cat.id)

        if params.min_price is not None:
            conditions.append(Product.base_price >= params.min_price)
        if params.max_price is not None:
            conditions.append(Product.base_price <= params.max_price)
        if params.min_rating is not None:
            conditions.append(Product.average_rating >= params.min_rating)
        if params.min_trust is not None:
            conditions.append(Product.trust_score >= params.min_trust)

        # Cursor-based pagination
        if params.cursor:
            try:
                cursor_ts = datetime.fromisoformat(params.cursor)
                conditions.append(Product.created_at < cursor_ts)
            except ValueError:
                pass

        # Sorting
        sort_map = {
            "price_asc": Product.base_price.asc(),
            "price_desc": Product.base_price.desc(),
            "rating": Product.average_rating.desc(),
            "trust": Product.trust_score.desc(),
            "newest": Product.created_at.desc(),
        }
        order = sort_map.get(params.sort_by or "trust", Product.trust_score.desc())

        query = (
            select(Product)
            .where(and_(*conditions))
            .options(selectinload(Product.category))
            .order_by(order)
            .limit(params.limit + 1)
        )

        result = await db.execute(query)
        products = result.scalars().all()

        has_more = len(products) > params.limit
        items = products[:params.limit]
        next_cursor = items[-1].created_at.isoformat() if has_more and items else None

        return {
            "items": [ProductOut.model_validate(p) for p in items],
            "next_cursor": next_cursor,
            "has_more": has_more,
        }

    @staticmethod
    async def create(data: ProductCreate, db: AsyncSession) -> Product:
        if data.sku:
            existing = await db.execute(select(Product).where(Product.sku == data.sku))
            if existing.scalar_one_or_none():
                raise ConflictError(f"Product with SKU '{data.sku}' already exists.")

        product = Product(**data.model_dump(exclude_none=True))
        db.add(product)
        await db.commit()
        await db.refresh(product)
        return product

    @staticmethod
    async def update(product_id: UUID, data: ProductUpdate, db: AsyncSession) -> Product:
        product = await ProductService.get_by_id(product_id, db)
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(product, field, value)
        await db.commit()
        await db.refresh(product)
        return product

    @staticmethod
    async def soft_delete(product_id: UUID, db: AsyncSession) -> None:
        product = await ProductService.get_by_id(product_id, db)
        product.deleted_at = datetime.now(UTC)
        await db.commit()

    @staticmethod
    async def get_price_comparison(product_id: UUID, db: AsyncSession) -> list[PriceComparisonRow]:
        """Get latest price per marketplace for comparison."""
        # Get latest price per marketplace using subquery
        subq = (
            select(
                PriceHistory.marketplace,
                func.max(PriceHistory.scraped_at).label("latest_scrape")
            )
            .where(PriceHistory.product_id == product_id)
            .group_by(PriceHistory.marketplace)
            .subquery()
        )

        result = await db.execute(
            select(PriceHistory).join(
                subq,
                and_(
                    PriceHistory.marketplace == subq.c.marketplace,
                    PriceHistory.scraped_at == subq.c.latest_scrape,
                    PriceHistory.product_id == product_id,
                )
            )
        )
        rows = result.scalars().all()

        if not rows:
            return []

        comparison = [
            PriceComparisonRow(
                marketplace=r.marketplace,
                marketplace_url=r.marketplace_url,
                price=r.price,
                shipping_cost=r.shipping_cost,
                total_price=r.price + r.shipping_cost,
                currency=r.currency,
                in_stock=r.in_stock,
            )
            for r in rows
        ]

        if comparison:
            min_total = min(c.total_price for c in comparison)
            for c in comparison:
                c.is_best_deal = c.total_price == min_total

        return sorted(comparison, key=lambda x: x.total_price)

    @staticmethod
    async def toggle_favorite(user_id: UUID, product_id: UUID, db: AsyncSession) -> bool:
        """Returns True if added, False if removed."""
        # Check if already favorited
        result = await db.execute(
            select(user_favorites).where(
                user_favorites.c.user_id == user_id,
                user_favorites.c.product_id == product_id,
            )
        )
        existing = result.first()

        if existing:
            await db.execute(
                user_favorites.delete().where(
                    user_favorites.c.user_id == user_id,
                    user_favorites.c.product_id == product_id,
                )
            )
            await db.commit()
            return False
        else:
            await db.execute(
                user_favorites.insert().values(user_id=user_id, product_id=product_id)
            )
            await db.commit()
            return True

    @staticmethod
    async def get_trending(db: AsyncSession, limit: int = 12) -> list[Product]:
        result = await db.execute(
            select(Product)
            .where(Product.is_active.is_(True), Product.deleted_at.is_(None))
            .options(selectinload(Product.category))
            .order_by(desc(Product.view_count), desc(Product.trust_score))
            .limit(limit)
        )
        return result.scalars().all()
