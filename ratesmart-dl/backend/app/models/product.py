from __future__ import annotations
from sqlalchemy import Column
import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Table,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.models.review import Review
    from app.models.price_history import PriceHistory
    from app.models.recommendation_log import RecommendationLog
    from app.models.user import User


# Many-to-many: user favorites
user_favorites = Table(
    "user_favorites",
    Base.metadata,
    Column("user_id", UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("product_id", UUID(as_uuid=True), ForeignKey("products.id", ondelete="CASCADE"), primary_key=True),
    Column("created_at", DateTime(timezone=True), server_default=func.now())
)


class Category(Base):
    __tablename__ = "categories"

    id: Mapped[uuid.UUID] = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = Column(String(100), unique=True, nullable=False)
    slug: Mapped[str] = Column(String(100), unique=True, nullable=False, index=True)
    description: Mapped[str | None] = Column(Text, nullable=True)
    icon: Mapped[str | None] = Column(String(50), nullable=True)

    products: Mapped[list["Product"]] = relationship("Product", back_populates="category")


class Product(Base):
    __tablename__ = "products"
    __table_args__ = (
        CheckConstraint("base_price >= 0", name="ck_product_price_positive"),
        CheckConstraint("trust_score >= 0 AND trust_score <= 100", name="ck_product_trust_score"),
        CheckConstraint("average_rating >= 0 AND average_rating <= 5", name="ck_product_avg_rating"),
        Index("ix_products_name_trgm", "name", postgresql_using="gin", postgresql_ops={"name": "gin_trgm_ops"}),
    )

    id: Mapped[uuid.UUID] = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    name: Mapped[str] = Column(String(500), nullable=False, index=True)
    description: Mapped[str | None] = Column(Text, nullable=True)
    brand: Mapped[str | None] = Column(String(200), nullable=True, index=True)
    model: Mapped[str | None] = Column(String(200), nullable=True)
    sku: Mapped[str | None] = Column(String(100), unique=True, nullable=True)
    base_price: Mapped[float] = Column(Float, nullable=False, default=0.0)
    image_urls: Mapped[str | None] = Column(Text, nullable=True)  # JSON array stored as text
    category_id: Mapped[uuid.UUID | None] = Column(
        UUID(as_uuid=True), ForeignKey("categories.id", ondelete="SET NULL"), nullable=True, index=True
    )

    # Metrics
    average_rating: Mapped[float] = Column(Float, default=0.0, nullable=False)
    review_count: Mapped[int] = Column(Integer, default=0, nullable=False)
    view_count: Mapped[int] = Column(Integer, default=0, nullable=False)
    trust_score: Mapped[float] = Column(Float, default=50.0, nullable=False, index=True)
    fake_review_probability: Mapped[float] = Column(Float, default=0.0, nullable=False)
    sentiment_score: Mapped[float] = Column(Float, default=0.5, nullable=False)

    # Status
    is_active: Mapped[bool] = Column(default=True, nullable=False, index=True)
    is_approved: Mapped[bool] = Column(default=True, nullable=False)

    # Timestamps
    created_at: Mapped[datetime] = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )
    updated_at: Mapped[datetime] = Column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )
    deleted_at: Mapped[datetime | None] = Column(DateTime(timezone=True), nullable=True)
    trust_score_updated_at: Mapped[datetime | None] = Column(DateTime(timezone=True), nullable=True)

    # Relationships
    category: Mapped["Category | None"] = relationship("Category", back_populates="products")
    reviews: Mapped[list["Review"]] = relationship("Review", back_populates="product", lazy="select")
    price_histories: Mapped[list["PriceHistory"]] = relationship(
        "PriceHistory", back_populates="product", order_by="PriceHistory.scraped_at.desc()"
    )
    recommendation_logs: Mapped[list["RecommendationLog"]] = relationship(
        "RecommendationLog", back_populates="product"
    )
    favorited_by: Mapped[list["User"]] = relationship(
        "User", secondary=user_favorites, lazy="select"
    )

    def __repr__(self) -> str:
        return f"<Product id={self.id} name={self.name[:40]}>"
