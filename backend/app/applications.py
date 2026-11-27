import io
import zipfile
from datetime import UTC, datetime
from pathlib import Path, PurePosixPath
from typing import Annotated, Literal
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_serializer
from sqlalchemy import func, or_, select

from app.dependencies import Applicant, CurrentUser, Db, get_approved_volunteer
from app.models import (
    Application,
    ApplicationEvent,
    ApplicationStatus,
    ApplicationTopic,
    Attachment,
)
from app.schemas import InputModel
from app.storage import get_storage_root, read_quota, reserve_upload

router = APIRouter(prefix="/api/v1", tags=["applications"])
MAX_FILE_SIZE = 10 * 1024 * 1024
MAX_FILES = 5
FILE_TYPES = {
    ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
}


class ApplicationCreate(InputModel):
    title: str = Field(min_length=1, max_length=100)
    topic: ApplicationTopic
    description: str = Field(min_length=1, max_length=2000)
    actions_taken: str = Field(default="", max_length=500)
    consent_data: Literal[True]


class AttachmentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    filename: str
    content_type: str
    size: int


class ApplicationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    number: str
    title: str
    topic: ApplicationTopic
    status: ApplicationStatus
    submitted_at: datetime
    description: str
    actions_taken: str
    contact_name: str
    contact_email: str
    contact_phone: str
    attachments: list[AttachmentRead]
    volunteer_name: str | None
    assigned_at: datetime | None
    updated_at: datetime
    answer_text: str | None
    answered_at: datetime | None

    @field_serializer("submitted_at", "assigned_at", "updated_at", "answered_at")
    def utc_timestamp(self, value: datetime | None) -> str | None:
        return value.replace(tzinfo=UTC).isoformat() if value else None


class ApplicationPage(BaseModel):
    items: list[ApplicationRead]
    total: int
    offset: int
    limit: int


def read_attachment(upload: UploadFile) -> Attachment:
    filename = PurePosixPath((upload.filename or "").replace("\\", "/")).name
    extension = PurePosixPath(filename).suffix.lower()
    if extension not in FILE_TYPES or len(filename) > 255 or any(ord(c) < 32 for c in filename):
        raise HTTPException(422, "Допустимые форматы файлов: PDF, DOC, DOCX, JPG, JPEG, PNG")
    content = upload.file.read(MAX_FILE_SIZE + 1)
    if not content or len(content) > MAX_FILE_SIZE:
        raise HTTPException(422, "Размер каждого файла должен быть от 1 байта до 10 МБ")
    valid = False
    if extension == ".pdf":
        valid = content.startswith(b"%PDF-")
    elif extension in {".jpg", ".jpeg"}:
        valid = content.startswith(b"\xff\xd8\xff")
    elif extension == ".png":
        valid = content.startswith(b"\x89PNG\r\n\x1a\n")
    elif extension == ".doc":
        valid = content.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1")
    elif extension == ".docx":
        try:
            with zipfile.ZipFile(io.BytesIO(content)) as archive:
                valid = {"[Content_Types].xml", "word/document.xml"}.issubset(archive.namelist())
        except (zipfile.BadZipFile, ValueError):
            pass
    if not valid:
        raise HTTPException(422, f"Содержимое файла «{filename}» не соответствует формату")
    return Attachment(
        filename=filename, content_type=FILE_TYPES[extension], size=len(content), content=content
    )


@router.post("/applications", response_model=ApplicationRead, status_code=201)
def create_application(
    user: Applicant,
    db: Db,
    response: Response,
    storage_root: Annotated[Path, Depends(get_storage_root)],
    payload: Annotated[str, Form(max_length=20000)],
    files: Annotated[list[UploadFile] | None, File()] = None,
):
    try:
        data = ApplicationCreate.model_validate_json(payload)
    except ValidationError as exc:
        raise HTTPException(
            422, [{"loc": error["loc"], "msg": error["msg"]} for error in exc.errors()]
        ) from None
    if len(files or []) > MAX_FILES:
        raise HTTPException(422, "Можно приложить не более 5 файлов")
    attachments = [read_attachment(upload) for upload in files or []]
    if attachments:
        reserve_upload(db, storage_root, sum(file.size for file in attachments))
    application = Application(
        user_id=user.id,
        **data.model_dump(exclude={"consent_data"}, mode="json"),
        contact_name=f"{user.first_name} {user.last_name}",
        contact_email=user.email,
        contact_phone=user.phone,
        attachments=attachments,
    )
    db.add(application)
    db.flush()
    db.add(ApplicationEvent(application_id=application.id, text="Обращение зарегистрировано"))
    db.commit()
    db.refresh(application)
    response.headers["Cache-Control"] = "no-store"
    return application


@router.get("/applications/upload-quota")
def upload_quota(
    user: Applicant,
    db: Db,
    response: Response,
    storage_root: Annotated[Path, Depends(get_storage_root)],
):
    _, usage = read_quota(db, storage_root)
    response.headers["Cache-Control"] = "no-store"
    return usage


@router.get("/applications/stats")
def application_stats(user: Applicant, db: Db, response: Response):
    rows = db.execute(
        select(Application.status, func.count())
        .where(Application.user_id == user.id)
        .group_by(Application.status)
    ).all()
    counts = {status.value: 0 for status in ApplicationStatus}
    counts.update(dict(rows))
    response.headers["Cache-Control"] = "no-store"
    return {"total": sum(counts.values()), **counts}


@router.get("/applications", response_model=ApplicationPage)
def list_applications(
    user: Applicant,
    db: Db,
    response: Response,
    q: str = Query(default="", max_length=100),
    status: ApplicationStatus | None = None,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
):
    conditions = [Application.user_id == user.id]
    if status:
        conditions.append(Application.status == status.value)
    if q.strip():
        conditions.append(
            or_(
                Application.title.contains(q.strip(), autoescape=True),
                Application.number.contains(q.strip(), autoescape=True),
                Application.description.contains(q.strip(), autoescape=True),
            )
        )
    total = db.scalar(select(func.count()).select_from(Application).where(*conditions))
    items = db.scalars(
        select(Application)
        .where(*conditions)
        .order_by(Application.submitted_at.desc(), Application.id.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    response.headers["Cache-Control"] = "no-store"
    return {"items": items, "total": total, "offset": offset, "limit": limit}


def accessible_application(application_id, user, db, *, conversation=False, lock=False):
    if user.role != "applicant":
        get_approved_volunteer(user)
    statement = select(Application).where(Application.id == application_id)
    if lock:
        statement = statement.with_for_update()
    application = db.scalar(statement)
    if application is None:
        raise HTTPException(404, "Обращение не найдено")
    if user.role == "applicant" and application.user_id == user.id:
        return application
    if user.role == "applicant":
        raise HTTPException(404, "Обращение не найдено")
    if application.volunteer_id == user.id or (
        not conversation and application.volunteer_id is None and application.status == "accepted"
    ):
        return application
    raise HTTPException(404, "Обращение не найдено")


@router.get("/applications/{application_id}", response_model=ApplicationRead)
def get_application(application_id: str, user: CurrentUser, db: Db, response: Response):
    application = accessible_application(application_id, user, db)
    response.headers["Cache-Control"] = "no-store"
    return application


@router.get("/applications/{application_id}/files/{attachment_id}")
def download_attachment(application_id: str, attachment_id: str, user: CurrentUser, db: Db):
    application = accessible_application(application_id, user, db)
    attachment = db.scalar(
        select(Attachment)
        .join(Application)
        .where(
            Attachment.id == attachment_id,
            Application.id == application_id,
            Attachment.application_id == application_id,
        )
    )
    if attachment is None:
        raise HTTPException(404, "Файл не найден")
    if (
        attachment.message_id
        and application.volunteer_id != user.id
        and application.user_id != user.id
    ):
        raise HTTPException(404, "Файл не найден")
    return Response(
        content=attachment.content,
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(attachment.filename, safe='')}",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
        },
    )
