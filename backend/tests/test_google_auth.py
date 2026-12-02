import pytest
from unittest.mock import patch, MagicMock
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.main import app as fastapi_app
from app.core.config import settings
from app.database.session import get_db, Base
from app.models.user import User, UserStats
from app.auth.utils import get_password_hash
import app.auth.google

SQLALCHEMY_DATABASE_URL = "sqlite:///file:testdb_google?mode=memory&cache=shared"
engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    poolclass=StaticPool,
    connect_args={"check_same_thread": False, "uri": True}
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(autouse=True)
def setup_db():
    Base.metadata.create_all(bind=engine)
    fastapi_app.dependency_overrides[get_db] = override_get_db
    yield
    fastapi_app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)


client = TestClient(fastapi_app)


def test_google_login_disabled_by_default_returns_503():
    response = client.post("/api/auth/google", json={"id_token": "fake-valid-google-id-token"})
    assert response.status_code == 503
    assert "disabled" in response.json()["detail"].lower()


def test_google_login_creates_new_user(monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_AUTH_ENABLED", True)
    fake_idinfo = {
        "email": "Google.Test+User@Example.com",
        "email_verified": True,
        "name": "Google Test User",
        "sub": "google_sub_123456789",
        "picture": "https://example.com/photo.jpg",
    }

    with patch("app.auth.google.verify_google_token", return_value=fake_idinfo):
        response = client.post("/api/auth/google", json={"id_token": "fake-valid-google-id-token"})

    assert response.status_code == 200
    data = response.json()
    assert data["user"]["email"] == "google.test+user@example.com"
    assert data["is_new_user"] is True
    assert data["has_selected_class"] is False
    assert "access_token" in response.cookies

    # Verify database persistence
    db = TestingSessionLocal()
    user = db.query(User).filter(User.google_sub == "google_sub_123456789").first()
    assert user is not None
    assert user.email == "google.test+user@example.com"
    assert user.hashed_password is None
    assert user.stats is not None
    db.close()


def test_google_login_existing_user_links_sub_and_returns_flags(monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_AUTH_ENABLED", True)
    db = TestingSessionLocal()
    existing = User(
        username="existing_hero",
        email="hero@example.com",
        hashed_password=get_password_hash("password123"),
    )
    db.add(existing)
    db.commit()
    db.refresh(existing)
    db.add(UserStats(user_id=existing.id, player_class="Python Mage"))
    db.commit()
    db.close()

    fake_idinfo = {
        "email": "Hero@Example.com",
        "email_verified": True,
        "name": "Hero User",
        "sub": "google_sub_existing",
        "picture": "https://example.com/hero.jpg",
    }

    with patch("app.auth.google.verify_google_token", return_value=fake_idinfo):
        response = client.post("/api/auth/google", json={"id_token": "fake-valid-token"})

    assert response.status_code == 200
    data = response.json()
    assert data["is_new_user"] is False
    assert data["has_selected_class"] is True
    assert data["user"]["username"] == "existing_hero"

    # Verify /auth/me works with returned bearer token
    me_res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {data['access_token']}"})
    assert me_res.status_code == 200
    assert me_res.json()["has_google"] is True
    assert me_res.json()["has_selected_class"] is True


def test_google_login_via_access_token(monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_AUTH_ENABLED", True)
    fake_userinfo = {
        "email": "oauth_access@example.com",
        "email_verified": True,
        "name": "OAuth Access User",
        "sub": "google_sub_access_001",
        "picture": "https://example.com/p.jpg",
    }

    with patch("app.auth.google.verify_google_access_token", return_value=fake_userinfo):
        response = client.post("/api/auth/google", json={"access_token": "fake-access-token"})

    assert response.status_code == 200
    data = response.json()
    assert data["user"]["email"] == "oauth_access@example.com"
    assert data["is_new_user"] is True


def test_google_user_password_login_returns_401_not_500():
    db = TestingSessionLocal()
    google_user = User(
        username="guser",
        email="guser@example.com",
        google_sub="sub_guser",
        hashed_password=None,
    )
    db.add(google_user)
    db.commit()
    db.close()

    response = client.post("/api/auth/login", data={"username": "guser", "password": "anypassword"})
    assert response.status_code == 401
    assert "Forgot Password" in response.json()["detail"]


def test_google_login_unverified_email_rejection(monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_AUTH_ENABLED", True)
    with patch(
        "app.auth.google.verify_google_token",
        side_effect=HTTPException(status_code=401, detail="Email not verified by Google"),
    ):
        response = client.post("/api/auth/google", json={"id_token": "fake-invalid-token"})

    assert response.status_code == 401


def test_google_login_missing_credential_returns_400(monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_AUTH_ENABLED", True)
    response = client.post("/api/auth/google", json={})
    assert response.status_code == 400


def test_verify_google_token_rejects_unverified_email_cleanly():
    with patch(
        "app.auth.google.id_token.verify_oauth2_token",
        return_value={"iss": "https://accounts.google.com", "email": "a@b.com", "sub": "123", "email_verified": False},
    ):
        with pytest.raises(HTTPException) as exc:
            app.auth.google.verify_google_token("some-token")
    assert exc.value.status_code == 401
    assert exc.value.detail == "Email not verified by Google"


def test_verify_google_token_does_not_bypass_audience_check():
    with patch(
        "app.auth.google.id_token.verify_oauth2_token",
        side_effect=ValueError("Token has wrong audience"),
    ) as mock_verify:
        with pytest.raises(HTTPException) as exc:
            app.auth.google.verify_google_token("wrong-aud-token")
    assert exc.value.status_code == 401
    assert "Invalid Google token" in exc.value.detail
    # Ensure verify_oauth2_token was always called with an explicit client_id audience
    for call in mock_verify.call_args_list:
        assert len(call.args) >= 3 and call.args[2]
