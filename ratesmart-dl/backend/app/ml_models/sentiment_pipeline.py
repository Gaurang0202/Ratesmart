from __future__ import annotations

import logging
import math
import os
import pickle
from pathlib import Path
from typing import Any

# numpy 2.x changed several APIs — import carefully
import numpy as np

logger = logging.getLogger(__name__)

# ── Sentiment Pipeline ────────────────────────────────────────────────────────

_sentiment_pipeline: Any = None


def load_sentiment_model() -> None:
    global _sentiment_pipeline
    try:
        # transformers 4.47 fully supports Python 3.13
        # Set tokenizers parallelism off to avoid fork-safety warnings in 3.13
        os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

        from transformers import pipeline as hf_pipeline
        model_name = os.getenv("SENTIMENT_MODEL_NAME", "distilbert-base-uncased-finetuned-sst-2-english")
        _sentiment_pipeline = hf_pipeline(
            "sentiment-analysis",
            model=model_name,
            truncation=True,
            max_length=512,
            batch_size=8,
            # device_map="auto" is supported on torch 2.5+
        )
        logger.info("Sentiment model loaded: %s", model_name)
    except Exception as exc:
        logger.warning("Failed to load HuggingFace sentiment model, using fallback: %s", exc)
        _sentiment_pipeline = None


def analyze_sentiment(text: str) -> tuple[str, float]:
    """Returns (label, score). Label: POSITIVE, NEGATIVE, NEUTRAL."""
    if _sentiment_pipeline is None:
        return _fallback_sentiment(text)
    try:
        result = _sentiment_pipeline(text[:512])[0]
        label = result["label"].upper()
        score = float(result["score"])
        if label == "POSITIVE":
            return "POSITIVE", score
        elif label == "NEGATIVE":
            return "NEGATIVE", score
        return "NEUTRAL", 0.5
    except Exception as exc:
        logger.error("Sentiment inference error: %s", exc)
        return _fallback_sentiment(text)


def analyze_sentiment_batch(texts: list[str]) -> list[tuple[str, float]]:
    """Batch sentiment analysis."""
    if _sentiment_pipeline is None:
        return [_fallback_sentiment(t) for t in texts]
    try:
        truncated = [t[:512] for t in texts]
        results = _sentiment_pipeline(truncated)
        out = []
        for r in results:
            label = r["label"].upper()
            score = float(r["score"])
            out.append((label, score))
        return out
    except Exception as exc:
        logger.error("Batch sentiment error: %s", exc)
        return [_fallback_sentiment(t) for t in texts]


def _fallback_sentiment(text: str) -> tuple[str, float]:
    """Simple keyword-based fallback sentiment."""
    text_lower = text.lower()
    positive_words = {"great", "excellent", "amazing", "good", "love", "perfect", "best", "wonderful", "fantastic"}
    negative_words = {"terrible", "awful", "horrible", "bad", "worst", "hate", "poor", "useless", "broken"}
    pos = sum(1 for w in positive_words if w in text_lower)
    neg = sum(1 for w in negative_words if w in text_lower)
    if pos > neg:
        return "POSITIVE", min(0.95, 0.6 + pos * 0.05)
    elif neg > pos:
        return "NEGATIVE", min(0.95, 0.6 + neg * 0.05)
    return "NEUTRAL", 0.5


# ── Fake Review Detector ──────────────────────────────────────────────────────

_fake_review_model: Any = None
_MODEL_PATH = Path("ml_weights/fake_review_model.pkl")


def load_fake_review_model() -> None:
    global _fake_review_model
    if _MODEL_PATH.exists():
        try:
            with open(_MODEL_PATH, "rb") as f:
                _fake_review_model = pickle.load(f)
            logger.info("Fake review model loaded from %s", _MODEL_PATH)
        except Exception as exc:
            logger.warning("Failed to load fake review model: %s", exc)
    else:
        logger.info("Fake review model not found, training on startup...")
        _train_fake_review_model()


def _extract_features(
    content: str,
    rating: int,
    avg_product_rating: float = 3.5,
    days_since_first_review: int = 30,
) -> list[float]:
    """Extract features for fake detection."""
    length = len(content)
    word_count = len(content.split())
    capital_ratio = sum(1 for c in content if c.isupper()) / max(len(content), 1)
    exclamation_count = content.count("!")
    question_count = content.count("?")
    rating_deviation = abs(rating - avg_product_rating) / 4.0  # normalize to 0-1
    review_speed_factor = max(0.0, 1.0 - days_since_first_review / 365.0)
    avg_word_length = sum(len(w) for w in content.split()) / max(word_count, 1)
    short_words = sum(1 for w in content.split() if len(w) <= 3) / max(word_count, 1)

    return [
        length,
        word_count,
        capital_ratio,
        exclamation_count,
        question_count,
        rating_deviation,
        review_speed_factor,
        avg_word_length,
        short_words,
    ]


def _train_fake_review_model() -> None:
    """Train a simple logistic regression for demo purposes.
    Compatible with scikit-learn 1.6 + numpy 2.x on Python 3.13.
    """
    global _fake_review_model
    try:
        from sklearn.linear_model import LogisticRegression
        from sklearn.preprocessing import StandardScaler
        from sklearn.pipeline import Pipeline

        # numpy 2.x: use rng object instead of np.random.seed (legacy API)
        rng = np.random.default_rng(42)
        n_samples = 1000
        half = n_samples // 2

        real_features = np.column_stack([
            rng.integers(50, 500, half),
            rng.integers(10, 100, half),
            rng.uniform(0, 0.15, half),
            rng.integers(0, 3, half),
            rng.integers(0, 2, half),
            rng.uniform(0, 0.3, half),
            rng.uniform(0, 0.5, half),
            rng.uniform(4, 7, half),
            rng.uniform(0.1, 0.4, half),
        ])
        fake_features = np.column_stack([
            rng.integers(5, 80, half),
            rng.integers(2, 15, half),
            rng.uniform(0.2, 0.6, half),
            rng.integers(3, 10, half),
            rng.integers(0, 1, half),
            rng.uniform(0.5, 1.0, half),
            rng.uniform(0.7, 1.0, half),
            rng.uniform(2, 4, half),
            rng.uniform(0.5, 0.8, half),
        ])

        X = np.vstack([real_features, fake_features])
        y = np.array([0] * half + [1] * half)

        model = Pipeline([
            ("scaler", StandardScaler()),
            # scikit-learn 1.6: solver='lbfgs' is default, no change needed
            ("lr", LogisticRegression(C=1.0, max_iter=200, random_state=42)),
        ])
        model.fit(X, y)

        _MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
        with open(_MODEL_PATH, "wb") as f:
            pickle.dump(model, f)

        _fake_review_model = model
        logger.info("Fake review model trained and saved.")
    except Exception as exc:
        logger.error("Failed to train fake review model: %s", exc)


def predict_fake_probability(
    content: str,
    rating: int,
    avg_product_rating: float = 3.5,
    days_since_first_review: int = 30,
) -> float:
    """Returns probability 0-1 that review is fake.
    Compatible with numpy 2.x (uses np.asarray instead of deprecated np.matrix).
    """
    if _fake_review_model is None:
        return _heuristic_fake_score(content, rating, avg_product_rating)
    try:
        features = _extract_features(content, rating, avg_product_rating, days_since_first_review)
        # numpy 2.x: np.array is preferred; np.matrix is removed
        X = np.array([features], dtype=np.float64)
        prob = _fake_review_model.predict_proba(X)[0][1]
        return round(float(prob), 4)
    except Exception as exc:
        logger.error("Fake prediction error: %s", exc)
        return _heuristic_fake_score(content, rating, avg_product_rating)


def _heuristic_fake_score(content: str, rating: int, avg_rating: float) -> float:
    """Simple rule-based fallback."""
    score = 0.0
    if len(content) < 20:
        score += 0.4
    if content.count("!") > 3:
        score += 0.2
    if rating == 5 and avg_rating < 3.5:
        score += 0.3
    return min(1.0, score)


def get_fake_explanation(probability: float) -> str:
    if probability < 0.3:
        return "Review appears authentic based on writing patterns and rating behavior."
    elif probability < 0.6:
        return "Some suspicious patterns detected: unusual rating deviation or writing style."
    else:
        return "High probability of fake review: extreme rating, suspicious brevity, or unusual posting speed."
