from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request
from sqlalchemy.orm import selectinload

from app.core.rate_limiter import limiter
from app.dependencies import CurrentAdmin, CurrentUser, DB, OptionalUser
from app.schemas.product import (
    ProductCreate,
    ProductDetail,
    ProductOut,
    ProductSearchParams,
    ProductUpdate,
)
from app.services.product_service import ProductService
from app.services.scraping_service import update_product_prices

router = APIRouter(prefix="/products", tags=["Products"])


@router.get("/search")
@limiter.limit("30/minute")
async def search_products(
    request: Request,
    db: DB,
    q: str | None = Query(None, max_length=500),
    category: str | None = None,
    min_price: float | None = Query(None, ge=0),
    max_price: float | None = Query(None, ge=0),
    min_rating: float | None = Query(None, ge=1, le=5),
    min_trust: float | None = Query(None, ge=0, le=100),
    sort_by: str | None = Query(None, pattern=r"^(price_asc|price_desc|rating|trust|newest)$"),
    cursor: str | None = None,
    limit: int = Query(20, ge=1, le=100),
) -> dict:
    params = ProductSearchParams(
        q=q,
        category=category,
        min_price=min_price,
        max_price=max_price,
        min_rating=min_rating,
        min_trust=min_trust,
        sort_by=sort_by,
        cursor=cursor,
        limit=limit,
    )
    return await ProductService.search(params, db)


@router.get("/trending", response_model=list[ProductOut])
async def get_trending(db: DB, limit: int = Query(12, ge=1, le=50)) -> list[ProductOut]:
    products = await ProductService.get_trending(db, limit=limit)
    return [ProductOut.model_validate(p) for p in products]


@router.get("/{product_id}", response_model=ProductDetail)
async def get_product(
    product_id: UUID,
    db: DB,
    background_tasks: BackgroundTasks,
    current_user: OptionalUser = None,
) -> ProductDetail:
    product = await ProductService.get_by_id(product_id, db)

    # Increment view count in background
    background_tasks.add_task(ProductService.increment_views, product_id, db)

    price_comparison = await ProductService.get_price_comparison(product_id, db)

    detail = ProductDetail.model_validate(product)
    detail.price_comparison = price_comparison
    return detail


@router.post("/", response_model=ProductOut, status_code=201)
@limiter.limit("10/minute")
async def create_product(
    request: Request,
    data: ProductCreate,
    db: DB,
    current_user: CurrentAdmin,
    background_tasks: BackgroundTasks,
) -> ProductOut:
    product = await ProductService.create(data, db)
    # Kick off price scraping in background
    background_tasks.add_task(
        update_product_prices, product.id, product.name, product.base_price, db
    )
    return ProductOut.model_validate(product)


@router.patch("/{product_id}", response_model=ProductOut)
@limiter.limit("10/minute")
async def update_product(
    request: Request,
    product_id: UUID,
    data: ProductUpdate,
    db: DB,
    current_user: CurrentAdmin,
) -> ProductOut:
    product = await ProductService.update(product_id, data, db)
    return ProductOut.model_validate(product)


@router.delete("/{product_id}", status_code=204)
async def delete_product(
    product_id: UUID,
    db: DB,
    current_user: CurrentAdmin,
) -> None:
    await ProductService.soft_delete(product_id, db)


@router.post("/{product_id}/favorite", status_code=200)
async def toggle_favorite(
    product_id: UUID,
    db: DB,
    current_user: CurrentUser,
) -> dict:
    added = await ProductService.toggle_favorite(current_user.id, product_id, db)
    return {"favorited": added, "message": "Added to favorites" if added else "Removed from favorites"}
