"""Server-only review command; no public endpoint can approve an application."""

import argparse

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.models import User, VolunteerProfile, VolunteerStatus, utcnow


def review_volunteer(
    db: Session, email: str, status: VolunteerStatus, note: str | None = None
) -> VolunteerProfile:
    user = db.scalar(select(User).where(User.email == email.strip().lower()))
    if not user or user.role != "volunteer" or not user.volunteer_profile:
        raise ValueError("Заявка волонтёра не найдена")
    if note and len(note) > 1000:
        raise ValueError("Комментарий должен быть не длиннее 1000 символов")
    profile = user.volunteer_profile
    profile.status = status.value
    profile.review_note = note
    profile.reviewed_at = None if status == VolunteerStatus.pending else utcnow()
    db.commit()
    return profile


def main():
    parser = argparse.ArgumentParser(description="Изменить статус заявки волонтёра на сервере")
    parser.add_argument("--email", required=True)
    parser.add_argument(
        "--status", choices=[status.value for status in VolunteerStatus], required=True
    )
    parser.add_argument("--note")
    args = parser.parse_args()
    with SessionLocal() as db:
        try:
            profile = review_volunteer(db, args.email, VolunteerStatus(args.status), args.note)
        except ValueError as exc:
            parser.error(str(exc))
        print(f"Статус заявки: {profile.status}")


if __name__ == "__main__":
    main()
