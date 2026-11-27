from typing import Annotated

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import InvalidTokenError
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import AuthSession, User, utcnow
from app.security import decode_token, digest_token

Db = Annotated[Session, Depends(get_db)]
bearer = HTTPBearer(auto_error=False)


def unauthorized() -> HTTPException:
    return HTTPException(401, "Требуется вход в аккаунт", headers={"WWW-Authenticate": "Bearer"})


def get_auth_session(
    db: Db,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> AuthSession:
    if not credentials or len(credentials.credentials) > 2048:
        raise unauthorized()
    try:
        claims = decode_token(credentials.credentials)
    except InvalidTokenError:
        raise unauthorized() from None
    session = db.get(AuthSession, digest_token(credentials.credentials))
    if session is None or session.expires_at <= utcnow() or session.user_id != claims["sub"]:
        raise unauthorized()
    return session


CurrentSession = Annotated[AuthSession, Depends(get_auth_session)]


def get_current_user(db: Db, session: CurrentSession) -> User:
    user = db.get(User, session.user_id)
    if user is None or not user.is_active:
        raise unauthorized()
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def get_applicant(user: CurrentUser) -> User:
    if user.role != "applicant":
        raise HTTPException(403, "Личный кабинет этой роли пока в разработке")
    return user


Applicant = Annotated[User, Depends(get_applicant)]


def get_approved_volunteer(user: CurrentUser) -> User:
    if (
        user.role != "volunteer"
        or not user.volunteer_profile
        or user.volunteer_profile.status != "approved"
    ):
        raise HTTPException(403, "Работа с обращениями доступна только одобренным волонтёрам")
    return user


ApprovedVolunteer = Annotated[User, Depends(get_approved_volunteer)]
