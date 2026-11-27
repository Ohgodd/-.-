import copy
import json
from datetime import date
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from app import db as db_module
from app.mentor_review import review_mentor
from app.models import MentorProfile, StorageQuota, User, VolunteerStatus

BASE = "/api/v1"


def submit(client, payload, files=None):
    return client.post(
        BASE + "/auth/register-mentor", data={"payload": json.dumps(payload)}, files=files
    )


def test_mentor_registration_proof_review_and_role_isolation(
    client, mentor_registration, db_factory
):
    proof = b"%PDF-1.7 diploma"
    payload = copy.deepcopy(mentor_registration)
    payload["mentor"]["workplaces"].append(
        {
            "organization": "Университет",
            "position": "Преподаватель",
            "start_month": "2015-09",
            "end_month": "2019-12",
            "duties": "Преподавание права",
        }
    )
    response = submit(client, payload, {"proof": ("diploma.pdf", proof, "application/pdf")})
    assert response.status_code == 201, response.text
    data = response.json()
    assert data["user"]["role"] == "mentor"
    assert data["user"]["volunteer_profile"] is None
    profile = data["user"]["mentor_profile"]
    assert profile["status"] == "pending" and len(profile["details"]["workplaces"]) == 2
    assert "course" not in profile["details"] and "graduation_year" not in profile["details"]
    assert "proof_content" not in profile and "password" not in response.text
    headers = {"Authorization": f"Bearer {data['access_token']}"}
    assert client.get(BASE + "/mentors/me/proof", headers=headers).content == proof
    assert client.get(BASE + "/mentors/me/proof").status_code == 401
    assert client.get(BASE + "/volunteers/me/proof", headers=headers).status_code == 404
    for changes in [
        {"role": "volunteer"},
        {"mentor_profile": {"status": "approved"}},
        {"status": "approved"},
    ]:
        assert client.patch(BASE + "/users/me", headers=headers, json=changes).status_code == 422
    for status in [VolunteerStatus.approved, VolunteerStatus.rejected, VolunteerStatus.pending]:
        with db_factory() as db:
            review_mentor(db, payload["email"], status, "Решение команды")
        me = client.get(BASE + "/users/me", headers=headers).json()
        assert me["mentor_profile"]["status"] == status.value
        assert me["mentor_profile"]["review_note"] == "Решение команды"
        assert client.get(BASE + "/volunteer/applications", headers=headers).status_code == 403
    login = client.post(
        BASE + "/auth/login", json={"email": payload["email"], "password": payload["password"]}
    )
    assert (
        login.status_code == 200 and login.json()["user"]["mentor_profile"]["status"] == "pending"
    )
    with db_factory() as db:
        assert db.get(MentorProfile, data["user"]["id"]).proof_content == proof
        assert db.get(StorageQuota, 1).uploaded_bytes == len(proof)


@pytest.mark.parametrize(
    "changes",
    [
        {"workplaces": []},
        {"legal_experience": "bad"},
        {"specializations": []},
        {"specializations": ["labor", "labor"]},
        {"course": "3"},
        {"graduation_year": 2030},
        {"professional_url": "javascript:alert(1)"},
        {"status": "approved"},
        {
            "workplaces": [
                {
                    "organization": " ",
                    "position": "Юрист",
                    "start_month": "2020-01",
                    "current": True,
                }
            ]
        },
        {
            "workplaces": [
                {
                    "organization": "Практика",
                    "position": "Юрист",
                    "start_month": "2999-01",
                    "current": True,
                }
            ]
        },
        {
            "workplaces": [
                {
                    "organization": "Практика",
                    "position": "Юрист",
                    "start_month": "2020-01",
                    "end_month": "2019-01",
                }
            ]
        },
        {
            "workplaces": [
                {
                    "organization": "Практика",
                    "position": "Юрист",
                    "start_month": "2020-01",
                    "current": True,
                    "end_month": "2025-01",
                }
            ]
        },
    ],
)
def test_invalid_mentor_details(client, mentor_registration, changes):
    payload = copy.deepcopy(mentor_registration)
    payload["mentor"].update(changes)
    assert submit(client, payload).status_code == 422


def test_required_mentor_details_and_upload_atomicity(
    client, mentor_registration, registration, headers, db_factory
):
    assert (
        client.post(BASE + "/auth/register", json={**registration, "role": "mentor"}).status_code
        == 422
    )
    assert submit(client, {**mentor_registration, "role": "applicant"}).status_code == 422
    assert (
        submit(
            client, mentor_registration, {"proof": ("bad.png", b"not a png", "image/png")}
        ).status_code
        == 422
    )
    # The existing applicant's email collides; quota reservation must roll back.
    assert (
        submit(
            client,
            mentor_registration,
            {"proof": ("diploma.pdf", b"%PDF-1.7 test", "application/pdf")},
        ).status_code
        == 409
    )
    with db_factory() as db:
        assert db.get(StorageQuota, 1).uploaded_bytes == 0
    assert client.get(BASE + "/mentors/me/proof", headers=headers).status_code == 404


def test_existing_mentor_backfilled_without_work_access(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'mentor-migration.db'}")
    monkeypatch.setattr(db_module, "engine", engine)
    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    command.upgrade(config, "0005")
    with Session(engine) as db:
        db.add(
            User(
                id="old-mentor",
                email="old-mentor@example.com",
                phone="+79990001234",
                password_hash="unchanged",
                first_name="Иван",
                last_name="Иванов",
                birth_date=date(1990, 1, 1),
                city="Москва",
                role="mentor",
                notifications={},
            )
        )
        db.commit()
    command.upgrade(config, "head")
    with engine.connect() as connection:
        assert connection.execute(
            text("SELECT status, details FROM mentor_profiles WHERE user_id='old-mentor'")
        ).one() == ("pending", None)
        assert (
            connection.execute(
                text("SELECT password_hash FROM users WHERE id='old-mentor'")
            ).scalar_one()
            == "unchanged"
        )
    engine.dispose()
