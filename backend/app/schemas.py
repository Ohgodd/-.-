import re
from datetime import UTC, date, datetime
from typing import Annotated, Literal, Self

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    HttpUrl,
    SecretStr,
    field_serializer,
    field_validator,
    model_validator,
)

from app.models import ContactMethod, Role, VolunteerStatus

Name = Annotated[str, Field(min_length=1, max_length=80)]
City = Annotated[str, Field(min_length=1, max_length=100)]
Telegram = Annotated[str, Field(min_length=1, max_length=64)]


class InputModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Notifications(InputModel):
    email: bool = True
    sms: bool = False
    telegram: bool = False


class VolunteerDetails(InputModel):
    institution: str = Field(min_length=1, max_length=200)
    faculty: str = Field(min_length=1, max_length=200)
    specialty: str = Field(min_length=1, max_length=200)
    course: Literal["1", "2", "3", "4", "5", "6", "graduate"]
    study_form: Literal["full_time", "part_time", "correspondence"]
    education_level: Literal[
        "higher", "bachelor", "specialist", "master", "college", "postgraduate"
    ]
    admission_year: int = Field(ge=1900, le=2200)
    graduation_year: int = Field(ge=1900, le=2200)
    student_id_url: HttpUrl | None = Field(default=None, max_length=2048)
    education_experience: str = Field(default="", max_length=500)
    motivation: str = Field(min_length=1, max_length=1000)
    experience: str = Field(default="", max_length=1000)
    interests: list[Literal["consultations", "education", "events", "documents", "media"]] = Field(
        min_length=1, max_length=5
    )
    weekly_hours: Literal["under_5", "5_10", "10_20", "over_20"]
    participation_format: Literal["online", "offline", "hybrid"]
    additional_info: str = Field(default="", max_length=500)

    @model_validator(mode="after")
    def valid_education(self) -> Self:
        if self.admission_year > date.today().year or self.graduation_year < self.admission_year:
            raise ValueError("Проверьте годы поступления и окончания обучения")
        if len(self.interests) != len(set(self.interests)):
            raise ValueError("Направления не должны повторяться")
        return self


class Workplace(InputModel):
    organization: str = Field(min_length=1, max_length=200)
    position: str = Field(min_length=1, max_length=200)
    start_month: str = Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    end_month: str | None = Field(default=None, pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    current: bool = False
    duties: str = Field(default="", max_length=1000)

    @model_validator(mode="after")
    def valid_period(self) -> Self:
        now = date.today().strftime("%Y-%m")
        if self.start_month < "1900-01" or self.start_month > now:
            raise ValueError("Проверьте дату начала работы")
        if self.current:
            if self.end_month is not None:
                raise ValueError("Для текущего места работы дата окончания не нужна")
        elif not self.end_month or not self.start_month <= self.end_month <= now:
            raise ValueError("Укажите корректную дату окончания работы")
        return self


class MentorDetails(InputModel):
    institution: str = Field(min_length=1, max_length=200)
    faculty: str = Field(min_length=1, max_length=200)
    specialty: str = Field(min_length=1, max_length=200)
    study_form: Literal["full_time", "part_time", "correspondence"]
    education_level: Literal[
        "higher", "bachelor", "specialist", "master", "college", "postgraduate"
    ]
    admission_year: int = Field(ge=1900, le=2200)
    qualification_url: HttpUrl | None = Field(default=None, max_length=2048)
    education_experience: str = Field(default="", max_length=500)
    workplaces: list[Workplace] = Field(min_length=1, max_length=10)
    legal_experience: Literal["under_1", "1_3", "3_5", "5_10", "over_10"]
    specializations: list[
        Literal[
            "labor", "civil", "family", "housing", "consumer", "administrative", "criminal", "other"
        ]
    ] = Field(min_length=1, max_length=8)
    mentoring_experience: str = Field(default="", max_length=1000)
    professional_url: HttpUrl | None = Field(default=None, max_length=2048)
    motivation: str = Field(min_length=1, max_length=1000)
    experience: str = Field(default="", max_length=1000)
    interests: list[Literal["consultations", "education", "events", "documents", "media"]] = Field(
        min_length=1, max_length=5
    )
    weekly_hours: Literal["under_5", "5_10", "10_20", "over_20"]
    participation_format: Literal["online", "offline", "hybrid"]
    additional_info: str = Field(default="", max_length=500)

    @model_validator(mode="after")
    def valid_details(self) -> Self:
        if self.admission_year > date.today().year:
            raise ValueError("Проверьте год поступления")
        if len(self.interests) != len(set(self.interests)) or len(self.specializations) != len(
            set(self.specializations)
        ):
            raise ValueError("Направления и специализации не должны повторяться")
        return self


class VolunteerProfileRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    details: VolunteerDetails | None
    status: VolunteerStatus
    submitted_at: datetime
    reviewed_at: datetime | None
    review_note: str | None
    proof_filename: str | None
    proof_content_type: str | None
    proof_size: int | None

    @field_serializer("submitted_at", "reviewed_at")
    def utc_timestamp(self, value: datetime | None) -> str | None:
        return value.replace(tzinfo=UTC).isoformat() if value else None


class MentorProfileRead(VolunteerProfileRead):
    details: MentorDetails | None


def normalize_phone(value: str) -> str:
    if not re.fullmatch(r"[+\d\s()\-]+", value):
        raise ValueError("Некорректный номер телефона")
    digits = re.sub(r"\D", "", value)
    if len(digits) == 11 and digits.startswith("8"):
        digits = "7" + digits[1:]
    if not 10 <= len(digits) <= 15:
        raise ValueError("Номер телефона должен содержать от 10 до 15 цифр")
    return "+" + digits


class RegisterRequest(InputModel):
    first_name: Name
    last_name: Name
    birth_date: date
    city: City
    email: EmailStr = Field(max_length=254)
    phone: str = Field(max_length=40)
    password: SecretStr
    role: Role = Role.applicant
    telegram: Telegram | None = None
    contact_method: ContactMethod = ContactMethod.email
    notifications: Notifications = Field(default_factory=Notifications)
    consent_data: Literal[True]
    consent_rules: Literal[True]
    volunteer: VolunteerDetails | None = None
    mentor: MentorDetails | None = None

    @field_validator("email", mode="after")
    @classmethod
    def email_lowercase(cls, value: str) -> str:
        return value.lower()

    @field_validator("phone")
    @classmethod
    def phone_normalized(cls, value: str) -> str:
        return normalize_phone(value)

    @field_validator("birth_date")
    @classmethod
    def valid_birth_date(cls, value: date) -> date:
        if not date(1900, 1, 1) <= value <= date.today():
            raise ValueError("Укажите корректную дату рождения")
        return value

    @field_validator("password")
    @classmethod
    def strong_password(cls, value: SecretStr) -> SecretStr:
        password = value.get_secret_value()
        if (
            not 8 <= len(password) <= 128
            or not any(c.isalpha() for c in password)
            or not any(c.isdigit() for c in password)
        ):
            raise ValueError("Пароль: от 8 до 128 символов, минимум одна буква и цифра")
        return value

    @model_validator(mode="after")
    def telegram_required(self) -> Self:
        if self.role == Role.mentor and (self.mentor is None or not self.telegram):
            raise ValueError("Для регистрации наставника заполните анкету и Telegram")
        if self.role != Role.mentor and self.mentor is not None:
            raise ValueError("Анкета наставника доступна только для роли mentor")
        if self.role == Role.volunteer and (self.volunteer is None or not self.telegram):
            raise ValueError("Для регистрации волонтёра заполните анкету и Telegram")
        if self.role != Role.volunteer and self.volunteer is not None:
            raise ValueError("Анкета волонтёра доступна только для роли volunteer")
        if (
            self.contact_method == ContactMethod.telegram or self.notifications.telegram
        ) and not self.telegram:
            raise ValueError("Укажите Telegram для выбранного способа связи")
        return self


class LoginRequest(InputModel):
    email: EmailStr = Field(max_length=254)
    password: SecretStr = Field(min_length=1, max_length=128)


class ProfileUpdate(InputModel):
    first_name: Name | None = None
    last_name: Name | None = None
    city: City | None = None
    telegram: Telegram | None = None
    contact_method: ContactMethod | None = None
    notifications: Notifications | None = None

    @model_validator(mode="after")
    def reject_null_required_fields(self) -> Self:
        for name in self.model_fields_set - {"telegram"}:
            if getattr(self, name) is None:
                raise ValueError(f"Поле {name} не может быть null")
        return self


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    first_name: str
    last_name: str
    birth_date: date
    city: str
    email: str
    phone: str
    role: Role
    telegram: str | None
    contact_method: ContactMethod
    notifications: Notifications
    email_verified: bool
    phone_verified: bool
    created_at: datetime
    updated_at: datetime
    volunteer_profile: VolunteerProfileRead | None = None
    mentor_profile: MentorProfileRead | None = None

    @field_serializer("created_at", "updated_at")
    def utc_timestamp(self, value: datetime) -> str:
        return value.replace(tzinfo=UTC).isoformat()


class AuthResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int
    user: UserRead
