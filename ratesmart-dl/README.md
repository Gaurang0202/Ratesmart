# RateSmart-DL 🌟

**AI-powered product rating, recommendation & price comparison platform.**  
Built as a production-grade B.Tech final year project — suitable for live demo, GitHub portfolio, and deployment.

---

## ✨ Features

| Feature | Details |
|---|---|
| **Sentiment Analysis** | DistilBERT (`distilbert-base-uncased-finetuned-sst-2-english`) — per-review POSITIVE/NEGATIVE/NEUTRAL |
| **Fake Review Detection** | LogisticRegression on 9 linguistic + behavioral features; 0–100% fake probability |
| **Trust Score** | Weighted formula: 0.4×authenticity + 0.3×sentiment + 0.2×seller + 0.1×volume |
| **NCF Recommendations** | Neural Collaborative Filtering (PyTorch); fallback to content-based + popularity |
| **Price Comparison** | Multi-marketplace (Amazon/Flipkart/Meesho/Myntra) scraping + mock; price history |
| **Auth** | JWT (15-min access + 7-day refresh), rotation, revocation, bcrypt, account lockout |
| **Admin Panel** | User management, review moderation, analytics charts |
| **PWA** | Offline support, service worker, installable |

---

## 🏗 Architecture

```
React SPA (Vite + TypeScript)
    ↓ Axios (auto refresh interceptor)
Nginx (static serve + API proxy)
    ↓
FastAPI (async, Gunicorn + Uvicorn workers)
    ↓ SQLAlchemy 2.0 async
PostgreSQL 15 (pg_trgm full-text search)
    + Redis (rate limiting, caching, Celery broker)
    + Celery (scraping every 6h, trust score daily)
    + ML Models (DistilBERT, LogisticRegression, NCF)
```

---

## 🚀 Quick Start

### Option 1 — Docker (Recommended)

```bash
# 1. Clone and setup env
git clone <repo-url> ratesmart-dl && cd ratesmart-dl
cp backend/.env.example backend/.env
# Edit backend/.env — set SECRET_KEY, REFRESH_SECRET_KEY

# 2. Start all services
docker compose up -d --build

# 3. Run migrations
docker compose exec backend alembic upgrade head

# 4. Seed database (1000 users, 500 products, 5000 reviews)
docker compose exec backend python -m app.utils.seed_data

# App available at http://localhost:80
# API docs at http://localhost:8000/docs
```

### Option 2 — Local Development

**Backend:**
```bash
cd backend

# Create virtual environment
python -m venv venv && source venv/bin/activate  # Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Setup environment
cp .env.example .env
# Edit .env with your DATABASE_URL, REDIS_URL, etc.

# Run migrations
alembic upgrade head

# Seed data
python -m app.utils.seed_data

# Start backend
uvicorn app.main:app --reload --port 8000
```

**Frontend:**
```bash
cd frontend
npm install
# Create .env.local if needed (VITE_API_URL=/api/v1)
npm run dev
# App at http://localhost:5173
```

**Celery (optional for background tasks):**
```bash
cd backend
celery -A app.tasks.scraping_tasks.celery_app worker --loglevel=info
celery -A app.tasks.scraping_tasks.celery_app beat --loglevel=info
```

---

## 🔑 Demo Credentials

| Role | Email | Password |
|---|---|---|
| Admin | `admin@ratesmart.ai` | `Admin@123!` |
| User | `demo@ratesmart.ai` | `Demo@1234!` |

---

## 📁 Project Structure

```
ratesmart-dl/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app + lifespan
│   │   ├── core/                # Config, DB, security, middleware
│   │   ├── models/              # SQLAlchemy ORM models
│   │   ├── schemas/             # Pydantic v2 schemas
│   │   ├── routes/v1/           # API endpoints
│   │   ├── services/            # Business logic
│   │   ├── ml_models/           # Sentiment, fake detection, NCF
│   │   ├── tasks/               # Celery tasks
│   │   └── utils/               # Seed data, helpers
│   ├── alembic/                 # Database migrations
│   ├── Dockerfile
│   ├── requirements.txt
│   └── .env.example
│
├── frontend/
│   ├── src/
│   │   ├── App.tsx              # Router + providers
│   │   ├── pages/               # Home, Search, ProductDetail, Dashboard, Admin
│   │   ├── components/          # ProductCard, TrustMeter, SentimentChart, etc.
│   │   ├── hooks/               # useAuth, useSearch, useInfiniteScroll
│   │   ├── store/               # Zustand auth + filter stores
│   │   ├── lib/                 # Axios client, validation schemas, utils
│   │   └── types/               # TypeScript interfaces
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
│
├── docker-compose.yml
├── scripts/init.sql             # PostgreSQL extensions
└── README.md
```

---

## 🔐 Security

- **JWT** — 15-min access token + 7-day refresh token with rotation and DB-level revocation
- **bcrypt** — salt rounds=12; password policy: 8+ chars, uppercase, number, special char
- **Rate limiting** — slowapi + Redis: 5/min auth, 30/min search, 10/min writes
- **Account lockout** — 5 failed logins → 15-min lockout
- **SQL injection** — SQLAlchemy ORM only (zero raw SQL)
- **XSS** — React escapes by default; no `dangerouslySetInnerHTML`
- **Security headers** — CSP, HSTS, X-Frame-Options, nosniff via middleware
- **Input validation** — Pydantic v2 strict mode on all request bodies
- **Audit logging** — all admin actions, failed logins, token refreshes

---

## 🤖 ML Models

### Trust Score Formula
```python
trust_score = (
    0.4 × (1 - fake_probability)    # Authenticity weight
    + 0.3 × sentiment_score          # Review sentiment
    + 0.2 × seller_reliability       # Rating-derived seller score
    + 0.1 × volume_factor            # log-scaled review count
) × 100
```

### Fake Review Features
```
review_length, word_count, capital_letter_ratio,
exclamation_count, question_count, rating_deviation,
review_speed_factor, avg_word_length, short_word_ratio
```

### Sentiment Pipeline
- Model: `distilbert-base-uncased-finetuned-sst-2-english`
- Batch inference with truncation at 512 tokens
- Keyword-based fallback if model unavailable

---

## 🗄 Database Schema

```
users          — UUID PK, email (unique), role, lockout, soft delete
products       — UUID PK, name (gin_trgm index), trust_score, soft delete
reviews        — UUID PK, UNIQUE(user_id, product_id), sentiment, fake_prob
price_history  — product_id, marketplace, price, scraped_at (indexed)
refresh_tokens — jti (unique), user_id, revoked, expires_at
audit_logs     — user_id, action, ip_address, created_at
categories     — id, name, slug (unique)
user_favorites — many-to-many (user_id, product_id)
```

---

## 🔗 API Endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/auth/register` | — | Create account |
| POST | `/api/v1/auth/login` | — | Login → tokens |
| POST | `/api/v1/auth/refresh` | — | Rotate tokens |
| POST | `/api/v1/auth/logout` | ✓ | Revoke refresh token |
| GET | `/api/v1/products/search` | — | Full-text search + filters |
| GET | `/api/v1/products/trending` | — | Top products by views+trust |
| GET | `/api/v1/products/{id}` | — | Product + price comparison |
| POST | `/api/v1/reviews/` | ✓ | Submit review |
| GET | `/api/v1/recommendations/` | optional | NCF recommendations |
| GET | `/api/v1/dashboard/favorites` | ✓ | User favorites |
| GET | `/api/v1/admin/stats` | admin | Platform analytics |
| GET | `/api/v1/admin/reviews/flagged` | admin | Fake review queue |
| GET | `/health` | — | Service health |
| GET | `/docs` | — | OpenAPI docs (dev only) |

---

## ⚙️ Environment Variables

```bash
# Security (REQUIRED — generate with: python -c "import secrets; print(secrets.token_hex(32))")
SECRET_KEY=<256-bit hex>
REFRESH_SECRET_KEY=<256-bit hex>

# Database
DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/ratesmart

# Redis
REDIS_URL=redis://localhost:6379/0

# CORS
ALLOWED_ORIGINS=http://localhost:5173

# ML (optional — uses fallback if unavailable)
SENTIMENT_MODEL_NAME=distilbert-base-uncased-finetuned-sst-2-english

# Email (optional — for password reset)
SMTP_HOST=smtp.mailtrap.io
SMTP_PORT=587
SMTP_USER=
SMTP_PASSWORD=

# Monitoring (optional)
SENTRY_DSN=
```

---

## 🧪 Running Tests

```bash
cd backend
pip install pytest pytest-asyncio httpx
pytest tests/ -v --asyncio-mode=auto
```

---

## 📊 Database Indexes

```sql
-- Product search (pg_trgm)
CREATE INDEX CONCURRENTLY ix_products_name_trgm 
  ON products USING gin(name gin_trgm_ops);

-- Common query indexes
CREATE INDEX ix_products_trust_score ON products(trust_score DESC);
CREATE INDEX ix_products_category_id ON products(category_id);
CREATE INDEX ix_reviews_product_id ON reviews(product_id);
CREATE INDEX ix_reviews_user_id ON reviews(user_id);
CREATE INDEX ix_price_history_product_scraped ON price_history(product_id, scraped_at DESC);
CREATE INDEX ix_refresh_tokens_jti ON refresh_tokens(jti);
```

---

## 🎯 Tech Stack Summary

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, TypeScript (strict), Tailwind CSS |
| UI Primitives | shadcn/ui, Radix UI, Framer Motion |
| State | TanStack Query v5, Zustand, React Hook Form + Zod |
| Backend | FastAPI, Python 3.13+, SQLAlchemy 2.0 async |
| Database | PostgreSQL 15 (pg_trgm), Alembic migrations |
| Cache/Queue | Redis, Celery |
| ML | HuggingFace Transformers, scikit-learn, PyTorch |
| Auth | JWT (python-jose), bcrypt (passlib), slowapi |
| Infra | Docker, Docker Compose, Nginx, Gunicorn + Uvicorn |

---

Built with ❤️ as a B.Tech final year project showcase.
