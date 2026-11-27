"""Server-only mentor review; approval does not grant volunteer work permissions."""

import argparse

from sqlalchemy import select

from app.db import SessionLocal
from app.models import User, VolunteerStatus, utcnow


def review_mentor(db, email, status, note=None):
    user = db.scalar(select(User).where(User.email == email.strip().lower()))
    if not user or user.role != "mentor" or not user.mentor_profile:
        raise ValueError("Заявка наставника не найдена")
    if note and len(note) > 1000:
        raise ValueError("Комментарий должен быть не длиннее 1000 символов")
    profile = user.mentor_profile
    profile.status = status.value
    profile.review_note = note
    profile.reviewed_at = None if status == VolunteerStatus.pending else utcnow()
    db.commit()
    return profile


def main():
    parser = argparse.ArgumentParser(description="Изменить статус заявки наставника на сервере")
    parser.add_argument("--email", required=True)
    parser.add_argument(
        "--status", choices=[status.value for status in VolunteerStatus], required=True
    )
    parser.add_argument("--note")
    args = parser.parse_args()
    with SessionLocal() as db:
        try:
            profile = review_mentor(db, args.email, VolunteerStatus(args.status), args.note)
        except ValueError as exc:
            parser.error(str(exc))
        print(f"Статус заявки: {profile.status}")


if __name__ == "__main__":
    main()
