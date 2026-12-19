from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.rate_limiter import limiter
from app.dependencies import CurrentUser, DB
from app.schemas.auth import (
    LoginRequest,
    PasswordResetConfirm,
    PasswordResetRequest,
    RefreshRequest,
    RegisterRequest,
    TokenResponse,
    UserPublic,
    UserUpdate,
)
from app.services.auth_service import AuthService

router = APIRouter(prefix="/auth", tags=["Authentication"])
_bearer = HTTPBearer(auto_error=False)


@router.post("/register", response_model=UserPublic, status_code=201)
@limiter.limit("5/minute")
async def register(
    request: Request,
    data: RegisterRequest,
    db: DB,
) -> UserPublic:
    ip = request.client.host if request.client else ""
    return await AuthService.register(data, db, ip=ip)


@router.post("/login", response_model=dict)
@limiter.limit("5/minute")
async def login(
    request: Request,
    data: LoginRequest,
    db: DB,
) -> dict:
    ip = request.client.host if request.client else ""
    token_resp, refresh_token = await AuthService.login(data.email, data.password, db, ip=ip)
    return {
        "access_token": token_resp.access_token,
        "token_type": token_resp.token_type,
        "expires_in": token_resp.expires_in,
        "refresh_token": refresh_token,
    }


@router.post("/refresh", response_model=dict)
@limiter.limit("20/minute")
async def refresh(
    request: Request,
    data: RefreshRequest,
    db: DB,
) -> dict:
    token_resp, new_refresh = await AuthService.refresh_tokens(data.refresh_token, db)
    return {
        "access_token": token_resp.access_token,
        "token_type": token_resp.token_type,
        "expires_in": token_resp.expires_in,
        "refresh_token": new_refresh,
    }


@router.post("/logout", status_code=204)
async def logout(
    data: RefreshRequest,
    current_user: CurrentUser,
    db: DB,
) -> None:
    await AuthService.logout(data.refresh_token, db, current_user.id)


@router.get("/me", response_model=UserPublic)
async def get_me(current_user: CurrentUser) -> UserPublic:
    return UserPublic.model_validate(current_user)


@router.patch("/me", response_model=UserPublic)
async def update_me(
    data: UserUpdate,
    current_user: CurrentUser,
    db: DB,
) -> UserPublic:
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(current_user, field, value)
    await db.commit()
    await db.refresh(current_user)
    return UserPublic.model_validate(current_user)


@router.post("/password-reset/request", status_code=202)
@limiter.limit("3/minute")
async def request_password_reset(
    request: Request,
    data: PasswordResetRequest,
    background_tasks: BackgroundTasks,
    db: DB,
) -> dict:
    from app.core.security import generate_password_reset_token
    # In production: send email with token
    token = generate_password_reset_token(data.email)
    # background_tasks.add_task(send_reset_email, data.email, token)
    return {"message": "If this email exists, a reset link has been sent."}


@router.post("/password-reset/confirm", status_code=200)
@limiter.limit("5/minute")
async def confirm_password_reset(
    request: Request,
    data: PasswordResetConfirm,
    db: DB,
) -> dict:
    await AuthService.reset_password(data.token, data.new_password, db)
    return {"message": "Password reset successful."}
