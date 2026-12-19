from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


# ── Category ──────────────────────────────────────────────────────────────────

class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    name: str
    slug: str
    icon: str | None = None


# ── Price History / Comparison ────────────────────────────────────────────────

class PriceHistoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    marketplace: str
    marketplace_url: str | None = None
    price: float
    shipping_cost: float
    currency: str
    in_stock: bool
    scraped_at: datetime


class PriceComparisonRow(BaseModel):
    marketplace: str
    marketplace_url: str | None = None
    price: float
    shipping_cost: float
    total_price: float
    currency: str
    in_stock: bool
    is_best_deal: bool = False


# ── Product ───────────────────────────────────────────────────────────────────

class ProductBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=500)
    description: str | None = Field(None, max_length=5000)
    brand: str | None = Field(None, max_length=200)
    model: str | None = Field(None, max_length=200)
    base_price: float = Field(..., ge=0)
    category_id: UUID | None = None


class ProductCreate(ProductBase):
    model_config = ConfigDict(strict=True)
    sku: str | None = Field(None, max_length=100)


class ProductUpdate(BaseModel):
    name: str | None = Field(None, min_length=2, max_length=500)
    description: str | None = Field(None, max_length=5000)
    brand: str | None = Field(None, max_length=200)
    base_price: float | None = Field(None, ge=0)
    is_active: bool | None = None
    is_approved: bool | None = None
    category_id: UUID | None = None


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    description: str | None = None
    brand: str | None = None
    model: str | None = None
    base_price: float
    image_urls: str | None = None  # JSON string
    category: CategoryOut | None = None
    average_rating: float
    review_count: int
    view_count: int
    trust_score: float
    fake_review_probability: float
    sentiment_score: float
    is_active: bool
    created_at: datetime
    updated_at: datetime


class ProductDetail(ProductOut):
    price_histories: list[PriceHistoryOut] = []
    price_comparison: list[PriceComparisonRow] = []


class ProductSearchParams(BaseModel):
    q: str | None = Field(None, max_length=500)
    category: str | None = None
    min_price: float | None = Field(None, ge=0)
    max_price: float | None = Field(None, ge=0)
    min_rating: float | None = Field(None, ge=1, le=5)
    min_trust: float | None = Field(None, ge=0, le=100)
    sort_by: str | None = Field(None, pattern=r"^(price_asc|price_desc|rating|trust|newest)$")
    cursor: str | None = None
    limit: int = Field(20, ge=1, le=100)

    @field_validator("max_price")
    @classmethod
    def max_gte_min(cls, v: float | None, info) -> float | None:
        min_p = info.data.get("min_price")
        if v is not None and min_p is not None and v < min_p:
            raise ValueError("max_price must be >= min_price")
        return v


# ── Review ────────────────────────────────────────────────────────────────────

class ReviewCreate(BaseModel):
    model_config = ConfigDict(strict=True)

    product_id: UUID
    rating: int = Field(..., ge=1, le=5)
    title: str | None = Field(None, max_length=200)
    content: str = Field(..., min_length=10, max_length=5000)
    idempotency_key: str | None = Field(None, max_length=64)


class ReviewUpdate(BaseModel):
    rating: int | None = Field(None, ge=1, le=5)
    title: str | None = Field(None, max_length=200)
    content: str | None = Field(None, min_length=10, max_length=5000)


class ReviewOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    product_id: UUID
    rating: int
    title: str | None = None
    content: str
    image_url: str | None = None
    sentiment_label: str | None = None
    sentiment_score: float | None = None
    fake_probability: float
    is_flagged: bool
    is_verified_purchase: bool
    created_at: datetime
    updated_at: datetime

    # Nested user info
    user_name: str | None = None
    user_avatar: str | None = None


class FakeScoreResponse(BaseModel):
    review_id: UUID
    fake_probability: float
    is_flagged: bool
    explanation: str
