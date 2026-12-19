#!/usr/bin/env bash
# =============================================================================
# RateSmart-DL — Local development setup script
# Usage: bash scripts/setup.sh
# =============================================================================
set -euo pipefail

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'

info()  { echo -e "${GREEN}[INFO]${NC}  $*"; }
warn()  { echo -e "${YELLOW}[WARN]${NC}  $*"; }
error() { echo -e "${RED}[ERROR]${NC} $*" >&2; }

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"

info "RateSmart-DL setup starting..."
cd "$ROOT_DIR"

# ── Check prerequisites ───────────────────────────────────────────────────────

check_cmd() {
  if ! command -v "$1" &>/dev/null; then
    error "$1 is required but not installed. Please install it first."
    exit 1
  fi
}

check_cmd python3
check_cmd pip
check_cmd node
check_cmd npm
check_cmd psql

PYTHON_VERSION=$(python3 -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")')
if [[ "$(python3 -c 'import sys; print(sys.version_info >= (3,13))')" != "True" ]]; then
  error "Python 3.13+ required (found $PYTHON_VERSION). Install via pyenv: pyenv install 3.13.1"
  exit 1
fi
info "Python $PYTHON_VERSION ✓"

# ── Backend setup ─────────────────────────────────────────────────────────────

info "Setting up backend..."
cd backend

if [[ ! -d ".venv" ]]; then
  python3 -m venv .venv
  info "Virtual environment created"
fi

source .venv/bin/activate
pip install --upgrade pip -q
pip install -r requirements.txt -q
info "Python dependencies installed"

if [[ ! -f ".env" ]]; then
  cp .env.example .env
  # Generate random secrets
  SECRET=$(python3 -c "import secrets; print(secrets.token_hex(32))")
  REFRESH_SECRET=$(python3 -c "import secrets; print(secrets.token_hex(32))")
  sed -i "s/replace-with-a-256-bit-random-hex-string/$SECRET/" .env
  sed -i "s/replace-with-another-256-bit-random-hex-string/$REFRESH_SECRET/" .env
  warn ".env created from template — review DATABASE_URL and REDIS_URL"
fi

# ── Database setup ────────────────────────────────────────────────────────────

info "Running Alembic migrations..."
alembic upgrade head

info "Seeding database (this may take a few minutes)..."
python -m app.utils.seed_data

# ── Frontend setup ────────────────────────────────────────────────────────────

info "Setting up frontend..."
cd "$ROOT_DIR/frontend"
npm ci --silent
info "Node dependencies installed"

# ── ML weights ────────────────────────────────────────────────────────────────

mkdir -p "$ROOT_DIR/backend/ml_weights"
info "ML weights directory ready (models download on first request)"

# ── Done ──────────────────────────────────────────────────────────────────────

echo ""
echo -e "${GREEN}╔═══════════════════════════════════════╗${NC}"
echo -e "${GREEN}║   RateSmart-DL setup complete! 🎉     ║${NC}"
echo -e "${GREEN}╚═══════════════════════════════════════╝${NC}"
echo ""
echo "  Backend:   cd backend && source .venv/bin/activate && uvicorn app.main:app --reload"
echo "  Frontend:  cd frontend && npm run dev"
echo "  API docs:  http://localhost:8000/docs"
echo "  App:       http://localhost:5173"
echo ""
echo "  Admin: admin@ratesmart.ai / Admin@123!"
echo "  Demo:  demo@ratesmart.ai  / Demo@1234!"
echo ""
