import os

os.environ.setdefault("JWT_SECRET", "test-only-secret-at-least-32-characters-long")

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.main import app
from app.models import StorageQuota
from app.storage import GROWTH_LIMIT_BYTES, get_storage_root


@pytest.fixture
def db_factory():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine)
    with factory() as db:
        db.add(
            StorageQuota(
                id=1,
                baseline_project_bytes=0,
                growth_limit_bytes=GROWTH_LIMIT_BYTES,
                uploaded_bytes=0,
            )
        )
        db.commit()
    yield factory
    engine.dispose()


@pytest.fixture
def client(db_factory, tmp_path):
    def override_db():
        with db_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_storage_root] = lambda: tmp_path
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def registration():
    return {
        "first_name": "Анна",
        "last_name": "Иванова",
        "birth_date": "2000-05-12",
        "city": "Москва",
        "email": "anna@example.com",
        "phone": "+7 (999) 123-45-67",
        "password": "Example12345",
        "role": "applicant",
        "consent_data": True,
        "consent_rules": True,
    }


BASE = "/api/v1"


@pytest.fixture
def headers(client, registration):
    auth = client.post(f"{BASE}/auth/register", json=registration).json()
    return {"Authorization": f"Bearer {auth['access_token']}"}


@pytest.fixture
def application():
    return {
        "title": "Консультация по трудовому договору",
        "topic": "labor",
        "description": "Работодатель не выплачивает зарплату за октябрь.",
        "actions_taken": "Направил письменное обращение работодателю.",
        "consent_data": True,
    }


@pytest.fixture
def volunteer_details():
    return {
        "institution": "МГЮА",
        "faculty": "Юридический факультет",
        "specialty": "Юриспруденция",
        "course": "3",
        "study_form": "full_time",
        "education_level": "bachelor",
        "admission_year": 2023,
        "graduation_year": 2027,
        "motivation": "Хочу помогать гражданам и получать практический опыт.",
        "interests": ["consultations", "documents"],
        "weekly_hours": "5_10",
        "participation_format": "online",
    }


@pytest.fixture
def volunteer_registration(registration, volunteer_details):
    return {
        **registration,
        "role": "volunteer",
        "telegram": "@anna",
        "volunteer": volunteer_details,
    }


@pytest.fixture
def mentor_registration(registration, volunteer_details):
    details = {
        key: value
        for key, value in volunteer_details.items()
        if key not in {"course", "graduation_year", "student_id_url"}
    }
    details.update(
        workplaces=[
            {
                "organization": "Юридическая практика",
                "position": "Юрист",
                "start_month": "2020-01",
                "current": True,
            }
        ],
        legal_experience="5_10",
        specializations=["labor", "civil"],
    )
    return {**registration, "role": "mentor", "telegram": "@anna", "mentor": details}
