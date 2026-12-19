from __future__ import annotations

from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError, OperationalError


# ── Domain exceptions ─────────────────────────────────────────────────────────

class AppError(Exception):
    """Base application exception."""
    status_code: int = 500
    detail: str = "An unexpected error occurred."

    def __init__(self, detail: str | None = None) -> None:
        self.detail = detail or self.__class__.detail
        super().__init__(self.detail)


class NotFoundError(AppError):
    status_code = 404
    detail = "Resource not found."


class UnauthorizedError(AppError):
    status_code = 401
    detail = "Authentication required."


class ForbiddenError(AppError):
    status_code = 403
    detail = "You do not have permission to perform this action."


class ConflictError(AppError):
    status_code = 409
    detail = "A conflict occurred with the current state of the resource."


class ValidationAppError(AppError):
    status_code = 422
    detail = "Validation error."


class RateLimitError(AppError):
    status_code = 429
    detail = "Too many requests. Please slow down."


class ServiceUnavailableError(AppError):
    status_code = 503
    detail = "The service is temporarily unavailable. Please try again later."


class AccountLockedError(AppError):
    status_code = 423
    detail = "Account temporarily locked due to too many failed login attempts."


# ── Exception handlers ────────────────────────────────────────────────────────

def _error_response(status_code: int, detail: str, headers: dict | None = None) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"error": True, "detail": detail},
        headers=headers or {},
    )


def register_exception_handlers(app: FastAPI) -> None:

    @app.exception_handler(AppError)
    async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
        return _error_response(exc.status_code, exc.detail)

    @app.exception_handler(IntegrityError)
    async def integrity_error_handler(request: Request, exc: IntegrityError) -> JSONResponse:
        msg = str(exc.orig) if exc.orig else "Database integrity error."
        if "unique" in msg.lower() or "duplicate" in msg.lower():
            return _error_response(409, "A resource with this identifier already exists.")
        return _error_response(409, "Database constraint violation.")

    @app.exception_handler(OperationalError)
    async def operational_error_handler(request: Request, exc: OperationalError) -> JSONResponse:
        return _error_response(503, "Database temporarily unavailable. Please retry shortly.", {"Retry-After": "5"})

    @app.exception_handler(404)
    async def not_found_handler(request: Request, exc: Exception) -> JSONResponse:
        return _error_response(404, "The requested resource was not found.")

    @app.exception_handler(405)
    async def method_not_allowed_handler(request: Request, exc: Exception) -> JSONResponse:
        return _error_response(405, "Method not allowed.")

    @app.exception_handler(500)
    async def internal_error_handler(request: Request, exc: Exception) -> JSONResponse:
        return _error_response(500, "An internal server error occurred.")
