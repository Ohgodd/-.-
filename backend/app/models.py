import enum
import secrets
import uuid
from datetime import UTC, date, datetime

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    LargeBinary,
    String,
    Text,
)
from sqlalchemy.dialects.mysql import DATETIME, LONGBLOB, MEDIUMTEXT
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


def utcnow() -> datetime:
    # MySQL DATETIME has no timezone; persist UTC consistently.
    return datetime.now(UTC).replace(tzinfo=None)


class Role(str, enum.Enum):
    applicant = "applicant"
    volunteer = "volunteer"
    mentor = "mentor"


class ContactMethod(str, enum.Enum):
    email = "email"
    phone = "phone"
    telegram = "telegram"


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    email: Mapped[str] = mapped_column(String(254), unique=True)
    phone: Mapped[str] = mapped_column(String(16), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    first_name: Mapped[str] = mapped_column(String(80))
    last_name: Mapped[str] = mapped_column(String(80))
    birth_date: Mapped[date] = mapped_column(Date)
    city: Mapped[str] = mapped_column(String(100))
    role: Mapped[str] = mapped_column(String(20), default=Role.applicant.value)
    telegram: Mapped[str | None] = mapped_column(String(64))
    contact_method: Mapped[str] = mapped_column(String(20), default=ContactMethod.email.value)
    notifications: Mapped[dict] = mapped_column(JSON)
    consent_data_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    consent_rules_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    email_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    phone_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)
    volunteer_profile: Mapped["VolunteerProfile | None"] = relationship(
        lazy="selectin", uselist=False, cascade="all, delete-orphan"
    )
    mentor_profile: Mapped["MentorProfile | None"] = relationship(
        lazy="selectin", uselist=False, cascade="all, delete-orphan"
    )


class VolunteerStatus(str, enum.Enum):
    pending = "pending"
    approved = "approved"
    rejected = "rejected"


class VolunteerProfile(Base):
    __tablename__ = "volunteer_profiles"

    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    details: Mapped[dict | None] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(20), default=VolunteerStatus.pending.value)
    submitted_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime)
    review_note: Mapped[str | None] = mapped_column(String(1000))
    proof_filename: Mapped[str | None] = mapped_column(String(255))
    proof_content_type: Mapped[str | None] = mapped_column(String(100))
    proof_size: Mapped[int | None]
    proof_content: Mapped[bytes | None] = mapped_column(
        LargeBinary().with_variant(LONGBLOB(), "mysql"), deferred=True
    )


class MentorProfile(Base):
    __tablename__ = "mentor_profiles"

    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    details: Mapped[dict | None] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(20), default=VolunteerStatus.pending.value)
    submitted_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime)
    review_note: Mapped[str | None] = mapped_column(String(1000))
    proof_filename: Mapped[str | None] = mapped_column(String(255))
    proof_content_type: Mapped[str | None] = mapped_column(String(100))
    proof_size: Mapped[int | None]
    proof_content: Mapped[bytes | None] = mapped_column(
        LargeBinary().with_variant(LONGBLOB(), "mysql"), deferred=True
    )


class AuthSession(Base):
    __tablename__ = "auth_sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime, index=True)


class ApplicationStatus(str, enum.Enum):
    accepted = "accepted"
    in_progress = "in_progress"
    awaiting_response = "awaiting_response"
    answer_ready = "answer_ready"
    resolved = "resolved"


class ApplicationTopic(str, enum.Enum):
    labor = "labor"
    consumer = "consumer"
    documents = "documents"
    education = "education"
    other = "other"


class Application(Base):
    __tablename__ = "applications"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    number: Mapped[str] = mapped_column(
        String(32),
        unique=True,
        default=lambda: f"IMU-{utcnow().year}-{secrets.token_hex(6).upper()}",
    )
    title: Mapped[str] = mapped_column(String(100))
    topic: Mapped[str] = mapped_column(String(24))
    description: Mapped[str] = mapped_column(Text)
    actions_taken: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(
        String(24), default=ApplicationStatus.accepted.value, index=True
    )
    submitted_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)
    consent_data_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    contact_name: Mapped[str] = mapped_column(String(161))
    contact_email: Mapped[str] = mapped_column(String(254))
    contact_phone: Mapped[str] = mapped_column(String(16))
    volunteer_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), index=True)
    volunteer: Mapped["User | None"] = relationship(foreign_keys=[volunteer_id], lazy="joined")
    assigned_at: Mapped[datetime | None] = mapped_column(DateTime)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    draft_text: Mapped[str] = mapped_column(Text().with_variant(MEDIUMTEXT(), "mysql"), default="")
    draft_version: Mapped[int] = mapped_column(default=0)
    answer_text: Mapped[str | None] = mapped_column(Text().with_variant(MEDIUMTEXT(), "mysql"))
    answered_at: Mapped[datetime | None] = mapped_column(DateTime)
    attachments: Mapped[list["Attachment"]] = relationship(
        cascade="all, delete-orphan",
        lazy="selectin",
        primaryjoin="and_(Application.id == Attachment.application_id, Attachment.message_id.is_(None))",
        overlaps="attachments",
    )

    @property
    def volunteer_name(self) -> str | None:
        if self.volunteer is None:
            return None
        return f"{self.volunteer.first_name} {self.volunteer.last_name}"


class ApplicationMessage(Base):
    __tablename__ = "application_messages"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    application_id: Mapped[str] = mapped_column(
        ForeignKey("applications.id", ondelete="CASCADE"), index=True
    )
    sender_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    sender_name: Mapped[str] = mapped_column(String(161))
    sender_role: Mapped[str] = mapped_column(String(20))
    text: Mapped[str] = mapped_column(Text().with_variant(MEDIUMTEXT(), "mysql"))
    kind: Mapped[str] = mapped_column(String(24), default="message")
    created_at: Mapped[datetime] = mapped_column(
        DateTime().with_variant(DATETIME(fsp=6), "mysql"), default=utcnow, index=True
    )
    attachments: Mapped[list["Attachment"]] = relationship(
        cascade="all, delete-orphan",
        lazy="selectin",
        overlaps="attachments",
    )


class ApplicationEvent(Base):
    __tablename__ = "application_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    application_id: Mapped[str] = mapped_column(
        ForeignKey("applications.id", ondelete="CASCADE"), index=True
    )
    text: Mapped[str] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(
        DateTime().with_variant(DATETIME(fsp=6), "mysql"), default=utcnow
    )


class Attachment(Base):
    __tablename__ = "attachments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    application_id: Mapped[str] = mapped_column(
        ForeignKey("applications.id", ondelete="CASCADE"), index=True
    )
    message_id: Mapped[str | None] = mapped_column(
        ForeignKey("application_messages.id", ondelete="CASCADE"), index=True
    )
    filename: Mapped[str] = mapped_column(String(255))
    content_type: Mapped[str] = mapped_column(String(100))
    size: Mapped[int]
    content: Mapped[bytes] = mapped_column(
        LargeBinary().with_variant(LONGBLOB(), "mysql"), deferred=True
    )


class StorageQuota(Base):
    __tablename__ = "storage_quota"

    id: Mapped[int] = mapped_column(primary_key=True)
    baseline_project_bytes: Mapped[int] = mapped_column(BigInteger)
    growth_limit_bytes: Mapped[int] = mapped_column(BigInteger)
    uploaded_bytes: Mapped[int] = mapped_column(BigInteger, default=0)
