"""Isolated local API for browser QA; never used by the application entrypoint."""

import os
from datetime import date

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import QueuePool

from app.db import Base, get_db
from app.main import app
from app.models import StorageQuota, User, VolunteerProfile
from app.security import password_hash
from app.storage import BASELINE_PROJECT_BYTES, GROWTH_LIMIT_BYTES

engine = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=QueuePool,
    pool_size=1,
    max_overflow=0,
)
Base.metadata.create_all(engine)
factory = sessionmaker(bind=engine)
with factory() as db:
    db.add(
        StorageQuota(
            id=1,
            baseline_project_bytes=BASELINE_PROJECT_BYTES,
            growth_limit_bytes=GROWTH_LIMIT_BYTES,
            uploaded_bytes=0,
        )
    )
    db.commit()
    if os.environ.get("QA_SEED_WORK") == "1":
        volunteer = User(
            email="work-volunteer@example.com",
            phone="+79993330001",
            password_hash=password_hash.hash("WorkBrowser123"),
            first_name="Александра",
            last_name="Кузнецова",
            birth_date=date(2001, 3, 14),
            city="Москва",
            role="volunteer",
            notifications={},
            volunteer_profile=VolunteerProfile(status="approved"),
        )
        db.add(volunteer)
        db.commit()


def qa_db():
    with factory() as session:
        yield session


app.dependency_overrides[get_db] = qa_db
