import os
import re
import random
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status, Request, Response
from fastapi.security import OAuth2PasswordRequestForm, OAuth2PasswordBearer
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session
from jose import JWTError, jwt
from app.database.session import get_db
from app.models.user import User, UserStats
from app.models.password_reset import PasswordResetToken
from app.schemas.user import UserCreate, User as UserSchema, Token, TokenData
from app.auth.utils import get_password_hash, verify_password, create_access_token
from app.core.config import settings
from app.core.limiter import limiter

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/auth", tags=["auth"])
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/auth/login")


def _set_auth_cookie(response: Response, token: str) -> None:
    """Attach JWT access_token cookie with environment-appropriate security flags."""
    cookie_secure = bool(
        settings.COOKIE_SECURE or os.environ.get("COOKIE_SECURE", "false").lower() == "true"
    )
    response.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        secure=cookie_secure,
        samesite="none" if cookie_secure else "lax",
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
    )


def _generate_unique_username(db: Session, email: str) -> str:
    """Generate a valid, unique username derived from a Google account email."""
    local_part = email.split("@")[0]
    base = re.sub(r"[^a-zA-Z0-9_]", "_", local_part).strip("_")
    if len(base) < 3:
        base = f"{base}_hero" if base else "adventurer"
    base = base[:24]

    candidate = base
    while db.query(User).filter(User.username == candidate).first():
        candidate = f"{base[:20]}_{random.randint(100, 9999)}"
    return candidate


def get_current_user(request: Request, db: Session = Depends(get_db)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    token = None
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header.split(" ", 1)[1].strip()
    if not token:
        token = request.cookies.get("access_token") or request.cookies.get("session")

    if not token:
        raise credentials_exception

    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    user = db.query(User).filter(User.username == username).first()
    if user is None:
        raise credentials_exception
    return user


@router.get("/me")
def read_current_user(current_user: User = Depends(get_current_user)):
    stats = current_user.stats
    return {
        "id": current_user.id,
        "username": current_user.username,
        "email": current_user.email,
        "is_admin": current_user.is_admin,
        "has_google": bool(current_user.google_sub),
        "has_selected_class": bool(stats and stats.player_class),
    }


@router.post("/register", response_model=UserSchema)
@limiter.limit("10/minute")
def register(request: Request, response: Response, user_in: UserCreate, db: Session = Depends(get_db)):
    clean_email = user_in.email.strip().lower()
    clean_username = user_in.username.strip()

    db_user = db.query(User).filter(func.lower(User.email) == clean_email).first()
    if db_user:
        raise HTTPException(status_code=400, detail="Email already registered")

    db_user = db.query(User).filter(User.username == clean_username).first()
    if db_user:
        raise HTTPException(status_code=400, detail="Username already taken")

    hashed_password = get_password_hash(user_in.password)
    new_user = User(
        username=clean_username,
        email=clean_email,
        hashed_password=hashed_password
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    # Initialize stats
    stats = UserStats(user_id=new_user.id)
    db.add(stats)

    # Log registration event
    from app.models.analytics import AnalyticsEvent
    reg_event = AnalyticsEvent(user_id=new_user.id, event_type="registration")
    db.add(reg_event)

    db.commit()

    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    token = create_access_token(
        data={"sub": new_user.username}, expires_delta=access_token_expires
    )

    _set_auth_cookie(response, token)
    return new_user

failed_login_attempts: dict = {}

def check_account_lockout(username: str):
    record = failed_login_attempts.get(username)
    if not record:
        return
    if record.get("locked_until") and datetime.now(timezone.utc) < record["locked_until"]:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Account locked due to 5 failed login attempts. Please try again in 15 minutes."
        )

def record_failed_login(username: str):
    now = datetime.now(timezone.utc)
    record = failed_login_attempts.get(username, {"count": 0, "locked_until": None})
    if record.get("locked_until") and now >= record["locked_until"]:
        record = {"count": 0, "locked_until": None}
    record["count"] += 1
    if record["count"] >= 5:
        record["locked_until"] = now + timedelta(minutes=15)
    failed_login_attempts[username] = record

def reset_failed_login(username: str):
    failed_login_attempts.pop(username, None)

@router.post("/login", response_model=Token)
@limiter.limit("15/minute")
def login(request: Request, response: Response, form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    identifier = form_data.username.strip()
    check_account_lockout(identifier)

    user = db.query(User).filter(
        (User.username == identifier) | (func.lower(User.email) == identifier.lower())
    ).first()
    if user and not user.hashed_password:
        detail = (
            "This account uses Google Sign-In. Please continue with Google or reset your password."
            if settings.GOOGLE_AUTH_ENABLED
            else "Password login is not set for this account. Please use Forgot Password to set a password."
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=detail,
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user or not verify_password(form_data.password, user.hashed_password):
        record_failed_login(identifier)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    reset_failed_login(identifier)

    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.username}, expires_delta=access_token_expires
    )

    # Log login event
    from app.models.analytics import AnalyticsEvent
    login_event = AnalyticsEvent(user_id=user.id, event_type="login")
    db.add(login_event)
    db.commit()

    _set_auth_cookie(response, access_token)
    return {"access_token": access_token, "token_type": "bearer"}

@router.post("/logout")
def logout(response: Response):
    cookie_secure = bool(
        settings.COOKIE_SECURE or os.environ.get("COOKIE_SECURE", "false").lower() == "true"
    )
    response.delete_cookie(key="access_token", path="/", samesite="none" if cookie_secure else "lax", secure=cookie_secure)
    response.delete_cookie(key="session", path="/", samesite="none" if cookie_secure else "lax", secure=cookie_secure)
    return {"message": "Logged out successfully"}


class ForgotPasswordRequest(BaseModel):
    email: str

class VerifyOTPRequest(BaseModel):
    email: str
    otp: str

class ResetPasswordRequest(BaseModel):
    email: str
    otp: str
    new_password: str

@router.post("/forgot-password")
def forgot_password(req: ForgotPasswordRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter((User.email == req.email) | (User.username == req.email)).first()
    if not user:
        return {"status": "success", "message": "If that account exists, an OTP has been generated."}

    import random
    generated_otp = f"{random.randint(100000, 999999)}"
    hashed_otp = get_password_hash(generated_otp)
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)

    db.query(PasswordResetToken).filter(PasswordResetToken.email == user.email).delete()

    reset_token = PasswordResetToken(
        email=user.email,
        hashed_otp=hashed_otp,
        expires_at=expires_at
    )
    db.add(reset_token)
    db.commit()

    logger.info(f"OTP for {user.email}: {generated_otp}")

    return {
        "status": "success",
        "message": f"Verification OTP generated for {user.email}",
        "otp_demo": generated_otp
    }

@router.post("/verify-otp")
def verify_otp(req: VerifyOTPRequest, db: Session = Depends(get_db)):
    token_record = db.query(PasswordResetToken).filter(
        PasswordResetToken.email == req.email,
        PasswordResetToken.expires_at > datetime.now(timezone.utc)
    ).order_by(PasswordResetToken.id.desc()).first()

    if not token_record or not verify_password(req.otp.strip(), token_record.hashed_otp):
        raise HTTPException(status_code=400, detail="Invalid or expired OTP code")

    return {"status": "valid"}

@router.post("/reset-password")
def reset_password(req: ResetPasswordRequest, db: Session = Depends(get_db)):
    token_record = db.query(PasswordResetToken).filter(
        PasswordResetToken.email == req.email,
        PasswordResetToken.expires_at > datetime.now(timezone.utc)
    ).order_by(PasswordResetToken.id.desc()).first()

    if not token_record or not verify_password(req.otp.strip(), token_record.hashed_otp):
        raise HTTPException(status_code=400, detail="Invalid or expired OTP code")

    user = db.query(User).filter(User.email == req.email).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    user.hashed_password = get_password_hash(req.new_password)
    db.delete(token_record)
    db.commit()

    return {"status": "success", "message": "Password reset successfully"}

class GoogleAuthRequest(BaseModel):
    id_token: Optional[str] = None
    access_token: Optional[str] = None
    code: Optional[str] = None
    redirect_uri: Optional[str] = None


@router.post("/google")
@limiter.limit("10/minute")
def google_auth(request: Request, body: GoogleAuthRequest, response: Response, db: Session = Depends(get_db)):
    if not settings.GOOGLE_AUTH_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google authentication is currently disabled.",
        )

    from app.auth.google import verify_google_token, verify_google_access_token, exchange_google_code
    from app.models.analytics import AnalyticsEvent

    if body.id_token:
        idinfo = verify_google_token(body.id_token)
    elif body.access_token:
        idinfo = verify_google_access_token(body.access_token)
    elif body.code:
        idinfo = exchange_google_code(body.code, body.redirect_uri or "postmessage")
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google credential (id_token, access_token, or code) is required"
        )

    google_sub = idinfo["sub"]
    email = idinfo["email"].strip().lower()
    name = idinfo.get("name", "")
    picture = idinfo.get("picture", "")

    user = db.query(User).filter(
        (User.google_sub == google_sub) | (func.lower(User.email) == email)
    ).first()

    is_new_user = False
    if not user:
        is_new_user = True
        clean_uname = _generate_unique_username(db, email)
        user = User(
            username=clean_uname,
            email=email,
            google_sub=google_sub,
            hashed_password=None
        )
        db.add(user)
        db.commit()
        db.refresh(user)

        stats = UserStats(user_id=user.id, rank="Novice", title="Google Adventurer")
        db.add(stats)
        db.add(AnalyticsEvent(user_id=user.id, event_type="registration"))
        db.commit()
    else:
        if user.google_sub and user.google_sub != google_sub:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This email is already linked to a different Google account."
            )
        if not user.google_sub:
            user.google_sub = google_sub
        stats = user.stats
        if not stats:
            stats = UserStats(user_id=user.id, rank="Novice", title="Google Adventurer")
            db.add(stats)
        db.add(AnalyticsEvent(user_id=user.id, event_type="login"))
        db.commit()

    has_selected_class = bool(user.stats and user.stats.player_class)

    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    token = create_access_token(
        data={"sub": user.username}, expires_delta=access_token_expires
    )

    _set_auth_cookie(response, token)

    return {
        "user": {
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "name": name,
            "avatar_url": picture,
            "is_admin": user.is_admin,
        },
        "is_new_user": is_new_user,
        "has_selected_class": has_selected_class,
        "access_token": token,
        "token_type": "bearer"
    }

