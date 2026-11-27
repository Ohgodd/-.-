from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import or_, select, text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app.dependencies import CurrentSession, CurrentUser, Db
from app.models import (
    Application,
    Attachment,
    AuthSession,
    MentorProfile,
    StorageQuota,
    User,
    VolunteerProfile,
)
from app.schemas import AuthResponse, LoginRequest, ProfileUpdate, RegisterRequest, UserRead
from app.security import create_session, dummy_password_hash, password_hash

router = APIRouter(prefix="/api/v1")


def auth_response(db: Db, user: User, response: Response) -> AuthResponse:
    token, expires_in = create_session(db, user)
    db.commit()
    response.headers["Cache-Control"] = "no-store"
    return AuthResponse(
        access_token=token, expires_in=expires_in, user=UserRead.model_validate(user)
    )


@router.post("/auth/register", response_model=AuthResponse, status_code=201, tags=["auth"])
def register(payload: RegisterRequest, db: Db, response: Response):
    return register_account(payload, db, response)


def register_account(
    payload: RegisterRequest, db: Db, response: Response, proof: Attachment | None = None
):
    existing = db.scalar(
        select(User.id).where(or_(User.email == payload.email, User.phone == payload.phone))
    )
    if existing:
        raise HTTPException(409, "Аккаунт с такой почтой или телефоном уже существует")
    values = payload.model_dump(
        exclude={"password", "consent_data", "consent_rules", "volunteer", "mentor"}, mode="json"
    )
    values["birth_date"] = payload.birth_date
    user = User(**values, password_hash=password_hash.hash(payload.password.get_secret_value()))
    if payload.volunteer:
        user.volunteer_profile = VolunteerProfile(details=payload.volunteer.model_dump(mode="json"))
    elif payload.mentor:
        user.mentor_profile = MentorProfile(details=payload.mentor.model_dump(mode="json"))
    profile = user.volunteer_profile if payload.volunteer else user.mentor_profile
    if profile and proof:
        profile.proof_filename = proof.filename
        profile.proof_content_type = proof.content_type
        profile.proof_size = proof.size
        profile.proof_content = proof.content
    db.add(user)
    try:
        db.flush()
        return auth_response(db, user, response)
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Аккаунт с такой почтой или телефоном уже существует") from None


@router.post("/auth/login", response_model=AuthResponse, tags=["auth"])
def login(payload: LoginRequest, db: Db, response: Response):
    user = db.scalar(select(User).where(User.email == str(payload.email).lower()))
    valid = password_hash.verify(
        payload.password.get_secret_value(), user.password_hash if user else dummy_password_hash()
    )
    if not user or not valid or not user.is_active:
        raise HTTPException(
            401, "Неверная почта или пароль", headers={"WWW-Authenticate": "Bearer"}
        )
    return auth_response(db, user, response)


@router.post("/auth/logout", status_code=204, tags=["auth"])
def logout(db: Db, session: CurrentSession):
    db.delete(session)
    db.commit()
    return Response(status_code=204)


@router.get("/users/me", response_model=UserRead, tags=["profile"])
def get_profile(user: CurrentUser, response: Response):
    response.headers["Cache-Control"] = "no-store"
    return user


@router.patch("/users/me", response_model=UserRead, tags=["profile"])
def update_profile(payload: ProfileUpdate, db: Db, user: CurrentUser, response: Response):
    changes = payload.model_dump(exclude_unset=True, mode="json")
    contact_method = changes.get("contact_method", user.contact_method)
    notifications = changes.get("notifications", user.notifications)
    telegram = changes.get("telegram", user.telegram)
    if (contact_method == "telegram" or notifications.get("telegram")) and not telegram:
        raise HTTPException(422, "Укажите Telegram для выбранного способа связи")
    for key, value in changes.items():
        setattr(user, key, value)
    db.commit()
    db.refresh(user)
    response.headers["Cache-Control"] = "no-store"
    return user


@router.get("/health/live", tags=["health"])
def live():
    return {"status": "ok"}


@router.get("/health/ready", tags=["health"])
def ready(db: Db):
    try:
        db.execute(text("SELECT 1"))
        db.execute(select(User.id).limit(1))
        db.execute(select(AuthSession.token_hash).limit(1))
        db.execute(select(Application.id).limit(1))
        db.execute(select(Attachment.id).limit(1))
        db.execute(select(VolunteerProfile.user_id).limit(1))
        db.execute(select(MentorProfile.user_id).limit(1))
        if db.get(StorageQuota, 1) is None:
            raise HTTPException(503, "Лимит хранения не настроен: примените миграции")
    except SQLAlchemyError:
        raise HTTPException(503, "База данных недоступна или миграции не применены") from None
    return {"status": "ok", "database": "ok"}
