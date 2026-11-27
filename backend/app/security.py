import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from functools import lru_cache

import jwt
from pwdlib import PasswordHash
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import AuthSession, User, utcnow

password_hash = PasswordHash.recommended()


@lru_cache
def dummy_password_hash() -> str:
    return password_hash.hash(secrets.token_urlsafe(32))


def digest_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_session(db: Session, user: User) -> tuple[str, int]:
    settings = get_settings()
    expires_in = settings.session_ttl_hours * 3600
    now = datetime.now(UTC)
    token = jwt.encode(
        {
            "sub": user.id,
            "jti": secrets.token_urlsafe(32),
            "iat": now,
            "exp": now + timedelta(seconds=expires_in),
            "iss": settings.jwt_issuer,
            "aud": settings.jwt_audience,
        },
        settings.jwt_secret.get_secret_value(),
        algorithm="HS256",
    )
    db.add(
        AuthSession(
            token_hash=digest_token(token),
            user_id=user.id,
            expires_at=utcnow() + timedelta(seconds=expires_in),
        )
    )
    return token, expires_in


def decode_token(token: str) -> dict:
    settings = get_settings()
    return jwt.decode(
        token,
        settings.jwt_secret.get_secret_value(),
        algorithms=["HS256"],
        issuer=settings.jwt_issuer,
        audience=settings.jwt_audience,
        options={"require": ["sub", "jti", "iat", "exp", "iss", "aud"]},
    )
