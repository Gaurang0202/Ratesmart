"""
Async tests for RateSmart-DL backend.
Run: pytest tests/ -v --asyncio-mode=auto
"""
from __future__ import annotations

import uuid
import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.pool import NullPool

from app.main import app
from app.core.database import Base, get_db
from app.core.security import hash_password
from app.models.user import User, UserRole

TEST_DB_URL = "postgresql+asyncpg://postgres:postgres@localhost:5432/ratesmart_test"

# ── Test DB setup ──────────────────────────────────────────────────────────────

@pytest.fixture(scope="session")
def anyio_backend():
    return "asyncio"


@pytest_asyncio.fixture(scope="session")
async def test_engine():
    engine = create_async_engine(TEST_DB_URL, poolclass=NullPool)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield engine
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


@pytest_asyncio.fixture
async def db_session(test_engine):
    session_factory = async_sessionmaker(test_engine, expire_on_commit=False)
    async with session_factory() as session:
        yield session
        await session.rollback()


@pytest_asyncio.fixture
async def client(db_session: AsyncSession):
    """HTTP test client with DB override."""
    async def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db

    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test",
    ) as ac:
        yield ac

    app.dependency_overrides.clear()


@pytest_asyncio.fixture
async def test_user(db_session: AsyncSession) -> User:
    user = User(
        email=f"test_{uuid.uuid4().hex[:8]}@example.com",
        hashed_password=hash_password("Test@1234!"),
        full_name="Test User",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    return user


@pytest_asyncio.fixture
async def admin_user(db_session: AsyncSession) -> User:
    user = User(
        email=f"admin_{uuid.uuid4().hex[:8]}@example.com",
        hashed_password=hash_password("Admin@1234!"),
        full_name="Admin User",
        role=UserRole.ADMIN,
        is_active=True,
        is_verified=True,
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    return user


async def get_auth_headers(client: AsyncClient, email: str, password: str) -> dict:
    resp = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


# ── Auth Tests ─────────────────────────────────────────────────────────────────

class TestAuth:
    async def test_register_success(self, client: AsyncClient):
        resp = await client.post("/api/v1/auth/register", json={
            "email": f"new_{uuid.uuid4().hex[:6]}@example.com",
            "password": "Valid@1234!",
            "full_name": "New User",
        })
        assert resp.status_code == 201
        data = resp.json()
        assert "id" in data
        assert data["email"] is not None

    async def test_register_duplicate_email(self, client: AsyncClient, test_user: User):
        resp = await client.post("/api/v1/auth/register", json={
            "email": test_user.email,
            "password": "Valid@1234!",
            "full_name": "Duplicate",
        })
        assert resp.status_code == 409

    async def test_register_weak_password(self, client: AsyncClient):
        resp = await client.post("/api/v1/auth/register", json={
            "email": "weakpw@example.com",
            "password": "weak",
            "full_name": "Weak Pw User",
        })
        assert resp.status_code == 422

    async def test_login_success(self, client: AsyncClient, test_user: User):
        resp = await client.post("/api/v1/auth/login", json={
            "email": test_user.email,
            "password": "Test@1234!",
        })
        assert resp.status_code == 200
        data = resp.json()
        assert "access_token" in data
        assert "refresh_token" in data

    async def test_login_wrong_password(self, client: AsyncClient, test_user: User):
        resp = await client.post("/api/v1/auth/login", json={
            "email": test_user.email,
            "password": "Wrong@1234!",
        })
        assert resp.status_code == 401

    async def test_login_nonexistent_user(self, client: AsyncClient):
        resp = await client.post("/api/v1/auth/login", json={
            "email": "nobody@example.com",
            "password": "Test@1234!",
        })
        assert resp.status_code == 401

    async def test_get_me(self, client: AsyncClient, test_user: User):
        headers = await get_auth_headers(client, test_user.email, "Test@1234!")
        resp = await client.get("/api/v1/auth/me", headers=headers)
        assert resp.status_code == 200
        assert resp.json()["email"] == test_user.email

    async def test_me_unauthenticated(self, client: AsyncClient):
        resp = await client.get("/api/v1/auth/me")
        assert resp.status_code == 401

    async def test_refresh_token(self, client: AsyncClient, test_user: User):
        login_resp = await client.post("/api/v1/auth/login", json={
            "email": test_user.email,
            "password": "Test@1234!",
        })
        refresh_token = login_resp.json()["refresh_token"]
        resp = await client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token})
        assert resp.status_code == 200
        assert "access_token" in resp.json()

    async def test_invalid_token_rejected(self, client: AsyncClient):
        resp = await client.get(
            "/api/v1/auth/me",
            headers={"Authorization": "Bearer invalid.token.here"},
        )
        assert resp.status_code == 401


# ── Health Check ───────────────────────────────────────────────────────────────

class TestHealth:
    async def test_health_endpoint(self, client: AsyncClient):
        resp = await client.get("/health")
        assert resp.status_code == 200
        data = resp.json()
        assert "status" in data
        assert "database" in data


# ── Product Tests ──────────────────────────────────────────────────────────────

class TestProducts:
    async def test_search_returns_results(self, client: AsyncClient):
        resp = await client.get("/api/v1/products/search")
        assert resp.status_code == 200
        data = resp.json()
        assert "items" in data
        assert "has_more" in data

    async def test_search_with_query(self, client: AsyncClient):
        resp = await client.get("/api/v1/products/search?q=samsung&limit=5")
        assert resp.status_code == 200

    async def test_search_invalid_sort(self, client: AsyncClient):
        resp = await client.get("/api/v1/products/search?sort_by=invalid")
        assert resp.status_code == 422

    async def test_trending_products(self, client: AsyncClient):
        resp = await client.get("/api/v1/products/trending")
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)

    async def test_get_nonexistent_product(self, client: AsyncClient):
        fake_id = str(uuid.uuid4())
        resp = await client.get(f"/api/v1/products/{fake_id}")
        assert resp.status_code == 404

    async def test_create_product_requires_admin(self, client: AsyncClient, test_user: User):
        headers = await get_auth_headers(client, test_user.email, "Test@1234!")
        resp = await client.post("/api/v1/products/", json={
            "name": "Test Product",
            "base_price": 999.0,
        }, headers=headers)
        assert resp.status_code == 403

    async def test_create_product_as_admin(self, client: AsyncClient, admin_user: User):
        headers = await get_auth_headers(client, admin_user.email, "Admin@1234!")
        resp = await client.post("/api/v1/products/", json={
            "name": "Admin Test Product",
            "base_price": 1499.0,
            "description": "A test product created by admin.",
        }, headers=headers)
        assert resp.status_code == 201
        data = resp.json()
        assert data["name"] == "Admin Test Product"
        assert data["base_price"] == 1499.0


# ── Review Tests ───────────────────────────────────────────────────────────────

class TestReviews:
    async def test_create_review_unauthenticated(self, client: AsyncClient):
        resp = await client.post("/api/v1/reviews/", json={
            "product_id": str(uuid.uuid4()),
            "rating": 4,
            "content": "Great product indeed!",
        })
        assert resp.status_code == 401

    async def test_review_invalid_rating(self, client: AsyncClient, test_user: User):
        headers = await get_auth_headers(client, test_user.email, "Test@1234!")
        resp = await client.post("/api/v1/reviews/", json={
            "product_id": str(uuid.uuid4()),
            "rating": 6,  # Invalid: max is 5
            "content": "This should fail validation.",
        }, headers=headers)
        assert resp.status_code == 422

    async def test_review_content_too_short(self, client: AsyncClient, test_user: User):
        headers = await get_auth_headers(client, test_user.email, "Test@1234!")
        resp = await client.post("/api/v1/reviews/", json={
            "product_id": str(uuid.uuid4()),
            "rating": 4,
            "content": "Too short",  # Less than 10 chars
        }, headers=headers)
        assert resp.status_code == 422


# ── Search Suggestions ─────────────────────────────────────────────────────────

class TestSearch:
    async def test_suggestions_require_query(self, client: AsyncClient):
        resp = await client.get("/api/v1/search/suggestions")
        assert resp.status_code == 422  # Missing required param

    async def test_suggestions_with_query(self, client: AsyncClient):
        resp = await client.get("/api/v1/search/suggestions?q=sam")
        assert resp.status_code == 200
        assert "suggestions" in resp.json()

    async def test_categories_list(self, client: AsyncClient):
        resp = await client.get("/api/v1/search/categories")
        assert resp.status_code == 200
        assert "categories" in resp.json()


# ── Admin Tests ────────────────────────────────────────────────────────────────

class TestAdmin:
    async def test_admin_stats_requires_admin(self, client: AsyncClient, test_user: User):
        headers = await get_auth_headers(client, test_user.email, "Test@1234!")
        resp = await client.get("/api/v1/admin/stats", headers=headers)
        assert resp.status_code == 403

    async def test_admin_stats_as_admin(self, client: AsyncClient, admin_user: User):
        headers = await get_auth_headers(client, admin_user.email, "Admin@1234!")
        resp = await client.get("/api/v1/admin/stats", headers=headers)
        assert resp.status_code == 200
        data = resp.json()
        assert "total_users" in data
        assert "total_products" in data
