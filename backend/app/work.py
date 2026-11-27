"""Approved volunteer work queue and participant-only conversations."""

from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile
from pydantic import BaseModel, ConfigDict, Field, field_serializer
from sqlalchemy import func, or_, select, update

from app.applications import (
    ApplicationPage,
    ApplicationRead,
    AttachmentRead,
    accessible_application,
    read_attachment,
)
from app.dependencies import ApprovedVolunteer, CurrentUser, Db
from app.models import Application, ApplicationEvent, ApplicationMessage, utcnow
from app.schemas import InputModel
from app.storage import get_storage_root, reserve_upload

router = APIRouter(prefix="/api/v1", tags=["volunteer work"])


class DraftInput(InputModel):
    text: str = Field(max_length=20000)
    version: int = Field(ge=0)


class VersionInput(InputModel):
    version: int = Field(ge=0)


class MessageRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    sender_id: str
    sender_name: str
    sender_role: str
    text: str
    kind: str
    created_at: datetime
    attachments: list[AttachmentRead]

    @field_serializer("created_at")
    def timestamp(self, value):
        return value.replace(tzinfo=UTC).isoformat()


class EventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    text: str
    created_at: datetime

    @field_serializer("created_at")
    def timestamp(self, value):
        return value.replace(tzinfo=UTC).isoformat()


def event(db, item, text):
    db.add(ApplicationEvent(application_id=item.id, text=text))


def assigned(application_id, user, db):
    return accessible_application(application_id, user, db, conversation=True, lock=True)


def uploads(db, item, files, storage_root):
    if len(files or []) > 10:
        raise HTTPException(422, "Можно прикрепить не более 10 файлов")
    attachments = [read_attachment(upload) for upload in files or []]
    if attachments:
        reserve_upload(db, storage_root, sum(file.size for file in attachments))
    for attachment in attachments:
        attachment.application_id = item.id
    return attachments


def message(user, item, text, kind, attachments):
    return ApplicationMessage(
        application_id=item.id,
        sender_id=user.id,
        sender_name=f"{user.first_name} {user.last_name}",
        sender_role=user.role,
        text=text,
        kind=kind,
        attachments=attachments,
    )


@router.get("/volunteer/applications/stats")
def stats(user: ApprovedVolunteer, db: Db, response: Response):
    counts = {
        key: 0
        for key in ["accepted", "in_progress", "awaiting_response", "answer_ready", "resolved"]
    }
    counts.update(
        dict(
            db.execute(
                select(Application.status, func.count())
                .where(Application.volunteer_id == user.id)
                .group_by(Application.status)
            ).all()
        )
    )
    available = db.scalar(
        select(func.count())
        .select_from(Application)
        .where(Application.volunteer_id.is_(None), Application.status == "accepted")
    )
    response.headers["Cache-Control"] = "no-store"
    return {**counts, "total": sum(counts.values()), "available": available}


@router.get("/volunteer/applications", response_model=ApplicationPage)
def queue(
    user: ApprovedVolunteer,
    db: Db,
    response: Response,
    scope: Literal["mine", "available"] = "mine",
    status: Literal["accepted", "in_progress", "awaiting_response", "answer_ready", "resolved"]
    | None = None,
    topic: Literal["labor", "consumer", "documents", "education", "other"] | None = None,
    q: str = Query(default="", max_length=100),
    sort: Literal["newest", "oldest"] = "newest",
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=10, ge=1, le=100),
):
    conditions = (
        [Application.volunteer_id == user.id]
        if scope == "mine"
        else [
            Application.volunteer_id.is_(None),
            Application.status == "accepted",
        ]
    )
    if status:
        conditions.append(Application.status == status)
    if topic:
        conditions.append(Application.topic == topic)
    if q.strip():
        conditions.append(
            or_(
                Application.title.contains(q.strip(), autoescape=True),
                Application.number.contains(q.strip(), autoescape=True),
            )
        )
    order = Application.submitted_at.desc() if sort == "newest" else Application.submitted_at.asc()
    response.headers["Cache-Control"] = "no-store"
    return {
        "items": db.scalars(
            select(Application)
            .where(*conditions)
            .order_by(order, Application.id)
            .offset(offset)
            .limit(limit)
        ).all(),
        "total": db.scalar(select(func.count()).select_from(Application).where(*conditions)),
        "offset": offset,
        "limit": limit,
    }


@router.post("/volunteer/applications/{application_id}/claim", response_model=ApplicationRead)
def claim(application_id: str, user: ApprovedVolunteer, db: Db):
    now = utcnow()
    result = db.execute(
        update(Application)
        .where(
            Application.id == application_id,
            Application.volunteer_id.is_(None),
            Application.status == "accepted",
        )
        .values(volunteer_id=user.id, status="in_progress", assigned_at=now, updated_at=now)
    )
    if not result.rowcount:
        raise HTTPException(409, "Обращение уже взято в работу или недоступно. Обновите список.")
    item = db.get(Application, application_id)
    event(db, item, f"{user.first_name} {user.last_name} взял(а) обращение в работу")
    db.commit()
    db.refresh(item)
    return item


@router.get("/volunteer/applications/{application_id}/draft")
def get_draft(application_id: str, user: ApprovedVolunteer, db: Db, response: Response):
    item = assigned(application_id, user, db)
    response.headers["Cache-Control"] = "no-store"
    return {"text": item.draft_text, "version": item.draft_version}


@router.patch("/volunteer/applications/{application_id}/draft")
def save_draft(application_id: str, body: DraftInput, user: ApprovedVolunteer, db: Db):
    item = assigned(application_id, user, db)
    if item.status == "resolved":
        raise HTTPException(409, "Ответ уже отправлен. Дополнения можно написать в чат.")
    changed = db.execute(
        update(Application)
        .where(
            Application.id == item.id,
            Application.draft_version == body.version,
            Application.status != "resolved",
        )
        .values(
            draft_text=body.text,
            draft_version=body.version + 1,
            status="in_progress" if item.status == "answer_ready" else item.status,
            updated_at=utcnow(),
        )
    )
    if not changed.rowcount:
        raise HTTPException(
            409, "Черновик изменён в другой вкладке. Обновите его перед сохранением."
        )
    db.commit()
    return {"text": item.draft_text, "version": item.draft_version}


@router.post("/volunteer/applications/{application_id}/prepare", response_model=ApplicationRead)
def prepare(application_id: str, body: VersionInput, user: ApprovedVolunteer, db: Db):
    item = assigned(application_id, user, db)
    if item.status not in {"in_progress", "awaiting_response"} or not item.draft_text.strip():
        raise HTTPException(409, "Сначала сохраните непустой черновик ответа.")
    if body.version != item.draft_version:
        raise HTTPException(409, "Черновик изменён. Обновите страницу.")
    item.status = "answer_ready"
    item.updated_at = utcnow()
    event(db, item, "Ответ подготовлен к отправке")
    db.commit()
    db.refresh(item)
    return item


@router.post("/volunteer/applications/{application_id}/send", response_model=ApplicationRead)
def send_answer(
    application_id: str,
    user: ApprovedVolunteer,
    db: Db,
    storage_root: Annotated[Path, Depends(get_storage_root)],
    version: Annotated[int, Form(ge=0)],
    files: Annotated[list[UploadFile] | None, File()] = None,
):
    item = assigned(application_id, user, db)
    if (
        item.status != "answer_ready"
        or not item.draft_text.strip()
        or version != item.draft_version
    ):
        raise HTTPException(409, "Ответ не готов к отправке, изменён или уже отправлен.")
    attachments = uploads(db, item, files, storage_root)
    item.answer_text = item.draft_text
    item.answered_at = item.updated_at = utcnow()
    item.status = "resolved"
    db.add(message(user, item, item.answer_text, "answer", attachments))
    event(db, item, "Готовый ответ отправлен заявителю")
    db.commit()
    db.refresh(item)
    return item


@router.get("/applications/{application_id}/messages")
def messages(
    application_id: str,
    user: CurrentUser,
    db: Db,
    response: Response,
    before: str | None = Query(default=None, max_length=36),
    limit: int = Query(default=50, ge=1, le=100),
):
    accessible_application(application_id, user, db, conversation=True)
    conditions = [ApplicationMessage.application_id == application_id]
    if before:
        cursor = db.get(ApplicationMessage, before)
        if not cursor or cursor.application_id != application_id:
            raise HTTPException(404, "Сообщение не найдено")
        conditions.append(
            or_(
                ApplicationMessage.created_at < cursor.created_at,
                (ApplicationMessage.created_at == cursor.created_at)
                & (ApplicationMessage.id < cursor.id),
            )
        )
    rows = list(
        db.scalars(
            select(ApplicationMessage)
            .where(*conditions)
            .order_by(ApplicationMessage.created_at.desc(), ApplicationMessage.id.desc())
            .limit(limit + 1)
        ).all()
    )
    response.headers["Cache-Control"] = "no-store"
    return {
        "items": [
            MessageRead.model_validate(row).model_dump(mode="json")
            for row in reversed(rows[:limit])
        ],
        "has_more": len(rows) > limit,
    }


@router.post("/applications/{application_id}/messages", response_model=MessageRead, status_code=201)
def post_message(
    application_id: str,
    user: CurrentUser,
    db: Db,
    storage_root: Annotated[Path, Depends(get_storage_root)],
    text: Annotated[str, Form(max_length=5000)] = "",
    kind: Annotated[Literal["message", "clarification"], Form()] = "message",
    files: Annotated[list[UploadFile] | None, File()] = None,
):
    item = assigned(application_id, user, db)
    if item.volunteer_id is None:
        raise HTTPException(409, "Переписка откроется, когда волонтёр возьмёт обращение в работу.")
    if not text.strip() and not files:
        raise HTTPException(422, "Введите сообщение или прикрепите файл.")
    if kind == "clarification" and (
        user.role != "volunteer" or not text.strip() or item.status == "resolved"
    ):
        raise HTTPException(409, "Запросить уточнение может волонтёр по открытому обращению.")
    attachments = uploads(db, item, files, storage_root)
    if kind == "clarification":
        item.status = "awaiting_response"
        event(db, item, "Волонтёр запросил уточнение у заявителя")
    elif user.role == "applicant" and item.status == "awaiting_response":
        item.status = "in_progress"
        event(db, item, "Заявитель ответил на запрос уточнения")
    item.updated_at = utcnow()
    entry = message(user, item, text.strip(), kind, attachments)
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry


@router.get("/applications/{application_id}/history", response_model=list[EventRead])
def history(application_id: str, user: CurrentUser, db: Db, response: Response):
    accessible_application(application_id, user, db)
    response.headers["Cache-Control"] = "no-store"
    return db.scalars(
        select(ApplicationEvent)
        .where(ApplicationEvent.application_id == application_id)
        .order_by(ApplicationEvent.created_at.desc(), ApplicationEvent.id.desc())
        .limit(200)
    ).all()
