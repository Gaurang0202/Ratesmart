FROM python:3.13-slim

WORKDIR /app

# System deps
# - gcc, g++: required for asyncpg, cryptography C extensions on 3.13
# - libpq-dev: PostgreSQL client for asyncpg/psycopg2
# - libffi-dev: cryptography package native build
# - curl: healthcheck
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc g++ libpq-dev libffi-dev curl \
    && rm -rf /var/lib/apt/lists/*

# Upgrade pip — critical for correct 3.13 wheel resolution
RUN pip install --no-cache-dir --upgrade pip setuptools wheel

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

RUN mkdir -p /app/logs /app/uploads /app/ml_weights

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://localhost:8000/health || exit 1

CMD ["gunicorn", "app.main:app", \
     "--worker-class", "uvicorn.workers.UvicornWorker", \
     "--workers", "4", \
     "--bind", "0.0.0.0:8000", \
     "--limit-max-requests", "10000", \
     "--timeout", "60", \
     "--keep-alive", "5", \
     "--access-logfile", "-", \
     "--error-logfile", "-"]
