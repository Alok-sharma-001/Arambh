import os
import logging
import requests as http_requests
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
from fastapi import HTTPException, status
from app.core.config import settings

logger = logging.getLogger(__name__)

DEFAULT_CLIENT_ID = "927585905560-n5l9jfohpa5igfkmun1qv37h7og9uu0m.apps.googleusercontent.com"
GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo"
GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"


def get_google_client_ids() -> list[str]:
    """Return configured Google OAuth Client IDs (comma-separated supported)."""
    raw = settings.GOOGLE_CLIENT_ID or os.environ.get("GOOGLE_CLIENT_ID") or DEFAULT_CLIENT_ID
    ids = [cid.strip() for cid in raw.split(",") if cid.strip()]
    return ids or [DEFAULT_CLIENT_ID]


def get_primary_google_client_id() -> str:
    """Return the primary Google OAuth Client ID."""
    return get_google_client_ids()[0]


def verify_google_token(token: str) -> dict:
    """
    Cryptographically verifies a Google ID Token using Google's public keys.
    Returns payload containing 'sub', 'email', 'email_verified', 'name', 'picture'.
    """
    if not token or not token.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Google token"
        )

    client_ids = get_google_client_ids()
    req = google_requests.Request()

    try:
        idinfo = None
        last_err: Exception | None = None
        for cid in client_ids:
            try:
                idinfo = id_token.verify_oauth2_token(
                    token.strip(), req, cid, clock_skew_in_seconds=10
                )
                break
            except ValueError as ve:
                last_err = ve

        if idinfo is None:
            raise ValueError(str(last_err) if last_err else "Token verification failed")

        if idinfo.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid Google token issuer"
            )

        if not idinfo.get("email_verified"):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Email not verified by Google"
            )
        if not idinfo.get("email") or not idinfo.get("sub"):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Google token missing required profile claims"
            )
        return idinfo
    except HTTPException:
        raise
    except ValueError as e:
        logger.error(f"Google token validation ValueError: {e}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid Google token: {str(e)}"
        )
    except Exception as e:
        logger.error(f"Google token validation Exception: {e}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Google token verification failed: {str(e)}"
        )


def verify_google_access_token(access_token: str) -> dict:
    """
    Verifies a Google OAuth2 access token against Google's tokeninfo and userinfo endpoints.
    Returns normalized user payload containing 'sub', 'email', 'email_verified', 'name', 'picture'.
    """
    if not access_token or not access_token.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Google access token"
        )

    clean_token = access_token.strip()
    allowed_client_ids = set(get_google_client_ids())

    try:
        tokeninfo_resp = http_requests.get(
            GOOGLE_TOKENINFO_URL,
            params={"access_token": clean_token},
            timeout=10,
        )
        if tokeninfo_resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired Google access token"
            )
        tokeninfo = tokeninfo_resp.json()
        aud = tokeninfo.get("aud") or tokeninfo.get("azp")
        if aud and aud not in allowed_client_ids:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Google access token audience mismatch"
            )

        userinfo_resp = http_requests.get(
            GOOGLE_USERINFO_URL,
            headers={"Authorization": f"Bearer {clean_token}"},
            timeout=10,
        )
        if userinfo_resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Failed to fetch Google user profile"
            )
        userinfo = userinfo_resp.json()

        if not userinfo.get("email_verified"):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Email not verified by Google"
            )
        if not userinfo.get("email") or not userinfo.get("sub"):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Google profile missing required claims"
            )
        return userinfo
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Google access token verification Exception: {e}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Google access token verification failed: {str(e)}"
        )


def exchange_google_code(code: str, redirect_uri: str = "postmessage") -> dict:
    """
    Exchanges a Google OAuth2 authorization code for tokens and verifies the resulting ID token.
    """
    if not code or not code.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Authorization code is required"
        )

    client_secret = (settings.GOOGLE_CLIENT_SECRET or os.environ.get("GOOGLE_CLIENT_SECRET") or "").strip()
    if not client_secret:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Google client secret is not configured on the server"
        )

    try:
        resp = http_requests.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code.strip(),
                "client_id": get_primary_google_client_id(),
                "client_secret": client_secret,
                "redirect_uri": redirect_uri or "postmessage",
                "grant_type": "authorization_code",
            },
            timeout=10,
        )
        data = resp.json()
        if resp.status_code != 200:
            detail = data.get("error_description") or data.get("error") or "Code exchange failed"
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Google OAuth code exchange failed: {detail}"
            )
        if data.get("id_token"):
            return verify_google_token(data["id_token"])
        if data.get("access_token"):
            return verify_google_access_token(data["access_token"])
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google token response missing id_token and access_token"
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Google code exchange Exception: {e}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Google OAuth code exchange failed: {str(e)}"
        )
