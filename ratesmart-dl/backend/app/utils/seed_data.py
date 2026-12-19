"""
Idempotent seed script.
Usage: python -m app.utils.seed_data
"""
from __future__ import annotations

import asyncio
import json
import logging
import random
import uuid
from datetime import UTC, datetime, timedelta

from faker import Faker
from sqlalchemy import select

from app.core.database import AsyncSessionLocal, engine
from app.core.database import Base
from app.core.security import hash_password
from app.ml_models.sentiment_pipeline import analyze_sentiment, predict_fake_probability
from app.models.product import Category, Product, user_favorites
from app.models.review import PriceHistory, Review
from app.models.user import User, UserRole

logger = logging.getLogger(__name__)
fake = Faker("en_IN")
Faker.seed(42)
random.seed(42)

CATEGORIES = [
    ("Electronics", "electronics", "💻"),
    ("Smartphones", "smartphones", "📱"),
    ("Laptops", "laptops", "🖥️"),
    ("Clothing", "clothing", "👕"),
    ("Footwear", "footwear", "👟"),
    ("Home & Kitchen", "home-kitchen", "🍳"),
    ("Books", "books", "📚"),
    ("Sports", "sports", "⚽"),
    ("Beauty", "beauty", "💄"),
    ("Toys", "toys", "🎮"),
]

MARKETPLACES = ["Amazon", "Flipkart", "Meesho", "Myntra", "Snapdeal"]

PRODUCT_TEMPLATES = [
    ("Samsung Galaxy S24 Ultra", "Smartphones", 89999, "Samsung"),
    ("Apple iPhone 15 Pro", "Smartphones", 134900, "Apple"),
    ("OnePlus 12R", "Smartphones", 39999, "OnePlus"),
    ("Dell XPS 15", "Laptops", 149999, "Dell"),
    ("MacBook Pro M3", "Laptops", 199990, "Apple"),
    ("Sony WH-1000XM5 Headphones", "Electronics", 24990, "Sony"),
    ("Bose QuietComfort 45", "Electronics", 29900, "Bose"),
    ("Nike Air Max 270", "Footwear", 10995, "Nike"),
    ("Adidas Ultraboost 22", "Footwear", 14999, "Adidas"),
    ("Levi's 511 Slim Jeans", "Clothing", 3499, "Levi's"),
    ("Instant Pot Duo 7-in-1", "Home & Kitchen", 8999, "Instant Pot"),
    ("Atomic Habits by James Clear", "Books", 499, "Penguin"),
    ("Yoga Mat Premium", "Sports", 1299, "Boldfit"),
    ("L'Oreal Revitalift Serum", "Beauty", 1499, "L'Oreal"),
    ("LEGO Technic Bugatti", "Toys", 18999, "LEGO"),
]

REVIEW_TEMPLATES_REAL = [
    "Excellent product! The quality is outstanding and it arrived well-packaged.",
    "Very satisfied with this purchase. Works exactly as described.",
    "Good value for money. The build quality feels premium.",
    "I've been using this for 3 months now and it still works perfectly.",
    "Decent product but the packaging could be improved.",
    "Great features for the price. Would recommend to friends.",
    "The product exceeded my expectations. Very happy with the purchase.",
    "Customer service was helpful when I had a query. Product is good.",
    "Solid performance. Battery life is impressive.",
    "Not bad, but I expected a bit more from this price point.",
]

REVIEW_TEMPLATES_FAKE = [
    "AMAZING PRODUCT!!! BEST EVER!!!! BUY NOW!!!!",
    "Perfect!!!! 5 stars!!!! Love it so much!!!!",
    "WOW!! INCREDIBLE!!! MUST BUY!!!",
    "Great great great!!! 5/5!!! Amazing quality!!!",
    "BEST PRODUCT I EVER BOUGHT!!!! 10/10!!!!",
]


async def seed_categories(session) -> dict[str, uuid.UUID]:
    """Returns {name: id}."""
    result = await session.execute(select(Category))
    existing = {c.name: c.id for c in result.scalars().all()}
    if existing:
        logger.info("Categories already seeded (%d)", len(existing))
        return existing

    cat_map = {}
    for name, slug, icon in CATEGORIES:
        cat = Category(name=name, slug=slug, icon=icon)
        session.add(cat)
        await session.flush()
        cat_map[name] = cat.id

    await session.commit()
    logger.info("Seeded %d categories", len(cat_map))
    return cat_map


async def seed_users(session, count: int = 1000) -> list[uuid.UUID]:
    result = await session.execute(select(User).limit(1))
    if result.scalar_one_or_none():
        result2 = await session.execute(select(User.id))
        ids = [row[0] for row in result2.fetchall()]
        logger.info("Users already seeded (%d)", len(ids))
        return ids

    hashed_pw = hash_password("Password1!")
    users = []

    # Admin user
    admin = User(
        email="admin@ratesmart.ai",
        hashed_password=hash_password("Admin@123!"),
        full_name="System Admin",
        role=UserRole.ADMIN,
        is_active=True,
        is_verified=True,
    )
    session.add(admin)
    await session.flush()
    users.append(admin.id)

    # Demo user
    demo = User(
        email="demo@ratesmart.ai",
        hashed_password=hash_password("Demo@1234!"),
        full_name="Demo User",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    session.add(demo)
    await session.flush()
    users.append(demo.id)

    # Bulk users
    batch = []
    for i in range(count - 2):
        u = User(
            email=f"user{i}_{fake.unique.email()}",
            hashed_password=hashed_pw,
            full_name=fake.name(),
            role=UserRole.USER,
            is_active=random.random() > 0.02,
            is_verified=random.random() > 0.3,
            created_at=datetime.now(UTC) - timedelta(days=random.randint(0, 365)),
        )
        batch.append(u)

    session.add_all(batch)
    await session.flush()
    for u in batch:
        users.append(u.id)

    await session.commit()
    logger.info("Seeded %d users (admin: admin@ratesmart.ai / Admin@123!)", count)
    return users


async def seed_products(session, cat_map: dict[str, uuid.UUID], count: int = 500) -> list[uuid.UUID]:
    result = await session.execute(select(Product).limit(1))
    if result.scalar_one_or_none():
        result2 = await session.execute(select(Product.id))
        ids = [row[0] for row in result2.fetchall()]
        logger.info("Products already seeded (%d)", len(ids))
        return ids

    product_ids = []

    # Seed template products
    for name, cat_name, price, brand in PRODUCT_TEMPLATES:
        cat_id = cat_map.get(cat_name) or list(cat_map.values())[0]
        p = Product(
            name=name,
            description=fake.paragraph(nb_sentences=4),
            brand=brand,
            base_price=float(price),
            category_id=cat_id,
            is_active=True,
            is_approved=True,
            created_at=datetime.now(UTC) - timedelta(days=random.randint(30, 365)),
        )
        session.add(p)
        await session.flush()
        product_ids.append(p.id)

    # Generate bulk products
    cat_ids = list(cat_map.values())
    brands = ["Samsung", "Apple", "Sony", "LG", "Xiaomi", "Bosch", "Philips", "HP", "Lenovo", "Asus"]
    batch = []
    for i in range(count - len(PRODUCT_TEMPLATES)):
        p = Product(
            name=f"{random.choice(brands)} {fake.word().title()} {fake.word().title()} {random.choice(['Pro', 'Plus', 'Lite', 'Ultra', ''])}".strip(),
            description=fake.paragraph(nb_sentences=5),
            brand=random.choice(brands),
            base_price=round(random.uniform(299, 150000), 2),
            category_id=random.choice(cat_ids),
            is_active=random.random() > 0.05,
            is_approved=random.random() > 0.02,
            created_at=datetime.now(UTC) - timedelta(days=random.randint(0, 730)),
        )
        batch.append(p)

    session.add_all(batch)
    await session.flush()
    for p in batch:
        product_ids.append(p.id)

    await session.commit()
    logger.info("Seeded %d products", len(product_ids))
    return product_ids


async def seed_price_history(session, product_ids: list[uuid.UUID]) -> None:
    # Check if already seeded
    from sqlalchemy import func
    count_result = await session.execute(
        select(func.count(PriceHistory.id))
    )
    if (count_result.scalar() or 0) > 0:
        logger.info("Price history already seeded")
        return

    batch = []
    for product_id in product_ids[:200]:  # Seed for first 200 products
        result = await session.execute(select(Product).where(Product.id == product_id))
        product = result.scalar_one_or_none()
        if not product:
            continue

        for days_ago in range(30, 0, -1):
            for marketplace in random.sample(MARKETPLACES, k=random.randint(2, 4)):
                variation = random.uniform(0.85, 1.25)
                price = round(product.base_price * variation, 2)
                batch.append(PriceHistory(
                    product_id=product_id,
                    marketplace=marketplace,
                    marketplace_url=f"https://{marketplace.lower()}.com/search?q={product.name[:20]}",
                    price=price,
                    shipping_cost=random.choice([0, 0, 49, 99]),
                    currency="INR",
                    in_stock=random.random() > 0.1,
                    scraped_at=datetime.now(UTC) - timedelta(days=days_ago),
                ))

    session.add_all(batch)
    await session.commit()
    logger.info("Seeded %d price history records", len(batch))


async def seed_reviews(session, user_ids: list[uuid.UUID], product_ids: list[uuid.UUID], count: int = 5000) -> None:
    from sqlalchemy import func
    count_result = await session.execute(select(func.count(Review.id)))
    if (count_result.scalar() or 0) > 0:
        logger.info("Reviews already seeded")
        return

    used_pairs: set[tuple] = set()
    batch = []

    for _ in range(count):
        # Avoid duplicate user-product pairs
        for _ in range(10):
            uid = random.choice(user_ids)
            pid = random.choice(product_ids)
            if (uid, pid) not in used_pairs:
                used_pairs.add((uid, pid))
                break
        else:
            continue

        is_fake = random.random() < 0.2
        rating = random.randint(4, 5) if is_fake else random.randint(1, 5)
        content = random.choice(REVIEW_TEMPLATES_FAKE if is_fake else REVIEW_TEMPLATES_REAL)
        content = content + " " + fake.sentence() if not is_fake else content

        label, sentiment_score = analyze_sentiment(content)
        fake_prob = predict_fake_probability(content, rating)

        review = Review(
            user_id=uid,
            product_id=pid,
            rating=rating,
            title=fake.sentence(nb_words=6) if not is_fake else None,
            content=content,
            sentiment_label=label,
            sentiment_score=sentiment_score,
            fake_probability=fake_prob,
            is_flagged=fake_prob >= 0.7,
            is_verified_purchase=random.random() > 0.5,
            created_at=datetime.now(UTC) - timedelta(days=random.randint(0, 180)),
        )
        batch.append(review)

    session.add_all(batch)
    await session.commit()
    logger.info("Seeded %d reviews", len(batch))


async def recompute_trust_scores(session, product_ids: list[uuid.UUID]) -> None:
    from app.services.trust_score_service import TrustScoreService
    logger.info("Recomputing trust scores for %d products...", len(product_ids[:100]))
    for pid in product_ids[:100]:
        await TrustScoreService.recompute_for_product(pid, session)
    logger.info("Trust scores updated.")


async def main() -> None:
    logging.basicConfig(level=logging.INFO)

    # Create tables
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with AsyncSessionLocal() as session:
        cat_map = await seed_categories(session)
        user_ids = await seed_users(session, count=1000)
        product_ids = await seed_products(session, cat_map, count=500)
        await seed_price_history(session, product_ids)
        await seed_reviews(session, user_ids, product_ids, count=5000)
        await recompute_trust_scores(session, product_ids)

    logger.info("✅ Seed complete!")
    logger.info("Admin: admin@ratesmart.ai / Admin@123!")
    logger.info("Demo:  demo@ratesmart.ai / Demo@1234!")


if __name__ == "__main__":
    asyncio.run(main())
