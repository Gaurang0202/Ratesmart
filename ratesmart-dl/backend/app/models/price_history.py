# Re-export from review.py for clean import paths
from app.models.review import PriceHistory, RecommendationLog

__all__ = ["PriceHistory", "RecommendationLog"]
