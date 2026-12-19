from __future__ import annotations

import logging
import os
from pathlib import Path
from typing import Any
from uuid import UUID

# numpy 2.x compatibility
import numpy as np
from sqlalchemy import select, func, desc
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.product import Product
from app.models.recommendation_log import RecommendationLog
from app.models.review import Review

logger = logging.getLogger(__name__)

# Suppress torch's new Python 3.13 beta warnings until 2.6 stabilises
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

_NCF_MODEL: Any = None
_PRODUCT_INDEX: dict[str, int] = {}
_USER_INDEX: dict[str, int] = {}
_MODEL_PATH = Path("ml_weights/ncf_model.pt")


# ── Simple NCF in PyTorch 2.5 ─────────────────────────────────────────────────

def _build_ncf_model(n_users: int, n_items: int, embed_dim: int = 32) -> Any:
    try:
        import torch
        import torch.nn as nn

        class NCF(nn.Module):
            def __init__(self, n_users: int, n_items: int, embed_dim: int) -> None:
                super().__init__()
                self.user_embed = nn.Embedding(n_users + 1, embed_dim)
                self.item_embed = nn.Embedding(n_items + 1, embed_dim)
                self.fc = nn.Sequential(
                    nn.Linear(embed_dim * 2, 64),
                    nn.ReLU(),
                    nn.Dropout(0.2),
                    nn.Linear(64, 32),
                    nn.ReLU(),
                    nn.Linear(32, 1),
                    nn.Sigmoid(),
                )

            def forward(self, user_ids, item_ids):
                u = self.user_embed(user_ids)
                i = self.item_embed(item_ids)
                x = torch.cat([u, i], dim=1)
                return self.fc(x).squeeze()

        return NCF(n_users, n_items, embed_dim)
    except ImportError:
        logger.warning("PyTorch not available, NCF disabled.")
        return None


def load_ncf_model() -> None:
    global _NCF_MODEL
    if _MODEL_PATH.exists():
        try:
            import torch
            # torch.jit.load works on 3.13 with PyTorch 2.5+
            # Use weights_only=True (default in 2.6, safer on 3.13)
            _NCF_MODEL = torch.jit.load(str(_MODEL_PATH))
            _NCF_MODEL.eval()
            logger.info("NCF model loaded from %s", _MODEL_PATH)
        except Exception as exc:
            logger.warning("Failed to load NCF model: %s", exc)
    else:
        logger.info("NCF model not found, will use popularity fallback.")


class RecommendationService:

    @staticmethod
    async def get_recommendations(
        user_id: UUID | None,
        product_id: UUID | None,
        db: AsyncSession,
        limit: int = 10,
    ) -> list[dict]:
        """Get product recommendations. Uses NCF if available, else popularity."""
        try:
            if user_id and _NCF_MODEL:
                return await RecommendationService._ncf_recommend(user_id, db, limit)
            elif product_id:
                return await RecommendationService._content_based(product_id, db, limit)
            else:
                return await RecommendationService._popular_products(db, limit)
        except Exception as exc:
            logger.error("Recommendation error: %s", exc)
            return await RecommendationService._popular_products(db, limit)

    @staticmethod
    async def _popular_products(db: AsyncSession, limit: int) -> list[dict]:
        result = await db.execute(
            select(Product)
            .where(Product.is_active.is_(True), Product.deleted_at.is_(None))
            .order_by(desc(Product.trust_score), desc(Product.view_count))
            .limit(limit)
        )
        products = result.scalars().all()
        return [
            {
                "product_id": str(p.id),
                "name": p.name,
                "trust_score": p.trust_score,
                "average_rating": p.average_rating,
                "base_price": p.base_price,
                "score": p.trust_score / 100,
                "source": "popularity",
            }
            for p in products
        ]

    @staticmethod
    async def _content_based(product_id: UUID, db: AsyncSession, limit: int) -> list[dict]:
        """Simple content-based: find products in same category with high trust."""
        result = await db.execute(
            select(Product).where(Product.id == product_id)
        )
        source = result.scalar_one_or_none()
        if source is None:
            return await RecommendationService._popular_products(db, limit)

        q = (
            select(Product)
            .where(
                Product.is_active.is_(True),
                Product.deleted_at.is_(None),
                Product.id != product_id,
            )
        )
        if source.category_id:
            q = q.where(Product.category_id == source.category_id)

        q = q.order_by(desc(Product.trust_score)).limit(limit)
        result = await db.execute(q)
        products = result.scalars().all()
        return [
            {
                "product_id": str(p.id),
                "name": p.name,
                "trust_score": p.trust_score,
                "average_rating": p.average_rating,
                "base_price": p.base_price,
                "score": p.trust_score / 100,
                "source": "content_based",
            }
            for p in products
        ]

    @staticmethod
    async def _ncf_recommend(user_id: UUID, db: AsyncSession, limit: int) -> list[dict]:
        """Use NCF model for personalized recommendations."""
        user_key = str(user_id)
        if user_key not in _USER_INDEX:
            return await RecommendationService._popular_products(db, limit)

        try:
            import torch
            uid = torch.tensor([_USER_INDEX[user_key]])
            all_item_ids = list(_PRODUCT_INDEX.values())
            item_tensor = torch.tensor(all_item_ids)
            user_tensor = uid.expand(len(all_item_ids))

            with torch.no_grad():
                scores = _NCF_MODEL(user_tensor, item_tensor).numpy()

            top_indices = np.argsort(scores)[::-1][:limit]
            product_keys = list(_PRODUCT_INDEX.keys())
            top_product_ids = [UUID(product_keys[i]) for i in top_indices if i < len(product_keys)]

            result = await db.execute(
                select(Product).where(Product.id.in_(top_product_ids))
            )
            products = {str(p.id): p for p in result.scalars().all()}
            out = []
            for pid, score in zip([str(p) for p in top_product_ids], scores[top_indices]):
                if pid in products:
                    p = products[pid]
                    out.append({
                        "product_id": pid,
                        "name": p.name,
                        "trust_score": p.trust_score,
                        "average_rating": p.average_rating,
                        "base_price": p.base_price,
                        "score": float(score),
                        "source": "ncf",
                    })
            return out
        except Exception as exc:
            logger.error("NCF inference failed: %s", exc)
            return await RecommendationService._popular_products(db, limit)

    @staticmethod
    async def log_click(user_id: UUID, product_id: UUID, db: AsyncSession) -> None:
        result = await db.execute(
            select(RecommendationLog)
            .where(RecommendationLog.user_id == user_id, RecommendationLog.product_id == product_id)
            .order_by(desc(RecommendationLog.created_at))
            .limit(1)
        )
        log = result.scalar_one_or_none()
        if log:
            log.clicked = True
            await db.commit()
