import json

import pytest
from sqlalchemy import select

from app.models import StorageQuota, User, VolunteerProfile, VolunteerStatus
from app.volunteer_review import review_volunteer

BASE = "/api/v1"


def submit(client, payload, files=None):
    return client.post(
        BASE + "/auth/register-volunteer", data={"payload": json.dumps(payload)}, files=files
    )


def test_pending_persists_and_server_review_changes_status(
    client, volunteer_registration, db_factory
):
    response = submit(client, volunteer_registration)
    assert response.status_code == 201, response.text
    data = response.json()
    headers = {"Authorization": f"Bearer {data['access_token']}"}
    assert data["user"]["volunteer_profile"]["status"] == "pending"
    assert data["user"]["volunteer_profile"]["details"]["institution"] == "МГЮА"
    assert data["user"]["volunteer_profile"]["reviewed_at"] is None
    for _ in range(2):
        assert (
            client.get(BASE + "/users/me", headers=headers).json()["volunteer_profile"]["status"]
            == "pending"
        )
    for payload in [
        {"status": "approved"},
        {"volunteer_profile": {"status": "approved"}},
        {"role": "mentor"},
    ]:
        assert client.patch(BASE + "/users/me", headers=headers, json=payload).status_code == 422
    with db_factory() as db:
        review_volunteer(
            db, volunteer_registration["email"], VolunteerStatus.approved, "Участие подтверждено"
        )
    profile = client.get(BASE + "/users/me", headers=headers).json()["volunteer_profile"]
    assert profile["status"] == "approved" and profile["reviewed_at"]
    assert profile["review_note"] == "Участие подтверждено"
    logged_in = client.post(
        BASE + "/auth/login",
        json={
            "email": volunteer_registration["email"],
            "password": volunteer_registration["password"],
        },
    )
    assert logged_in.json()["user"]["volunteer_profile"]["status"] == "approved"
    assert client.get(BASE + "/applications", headers=headers).status_code == 403
    with db_factory() as db:
        review_volunteer(
            db,
            volunteer_registration["email"],
            VolunteerStatus.rejected,
            "Нужно уточнить образование",
        )
    assert (
        client.get(BASE + "/users/me", headers=headers).json()["volunteer_profile"]["status"]
        == "rejected"
    )


def test_proof_private_and_quota_transactional(
    client, volunteer_registration, registration, db_factory
):
    proof = b"%PDF-1.7\nstudent id"
    response = submit(
        client, volunteer_registration, [("proof", ("student.pdf", proof, "application/pdf"))]
    )
    assert response.status_code == 201, response.text
    data = response.json()
    headers = {"Authorization": f"Bearer {data['access_token']}"}
    assert data["user"]["volunteer_profile"]["proof_filename"] == "student.pdf"
    assert "proof_content" not in data["user"]["volunteer_profile"]
    assert client.get(BASE + "/volunteers/me/proof", headers=headers).content == proof
    assert client.get(BASE + "/volunteers/me/proof").status_code == 401
    other = client.post(
        BASE + "/auth/register",
        json={**registration, "email": "other@example.com", "phone": "+79990000000"},
    ).json()
    assert (
        client.get(
            BASE + "/volunteers/me/proof",
            headers={"Authorization": "Bearer " + other["access_token"]},
        ).status_code
        == 404
    )
    assert (
        submit(
            client, volunteer_registration, [("proof", ("student.pdf", proof, "application/pdf"))]
        ).status_code
        == 409
    )
    with db_factory() as db:
        assert db.get(StorageQuota, 1).uploaded_bytes == len(proof)


def test_invalid_or_over_quota_proof_creates_no_account(client, volunteer_registration, db_factory):
    assert (
        submit(
            client, volunteer_registration, [("proof", ("bad.pdf", b"not-pdf", "application/pdf"))]
        ).status_code
        == 422
    )
    with db_factory() as db:
        db.get(StorageQuota, 1).growth_limit_bytes = 1
        db.commit()
    assert (
        submit(
            client,
            volunteer_registration,
            [("proof", ("student.pdf", b"%PDF-1.7", "application/pdf"))],
        ).status_code
        == 507
    )
    with db_factory() as db:
        assert db.scalar(select(User)) is None
        assert db.scalar(select(VolunteerProfile)) is None
        assert db.get(StorageQuota, 1).uploaded_bytes == 0
    assert submit(client, volunteer_registration).status_code == 201


@pytest.mark.parametrize(
    "changes",
    [
        {"motivation": " "},
        {"motivation": "x" * 1001},
        {"interests": []},
        {"interests": ["invalid"]},
        {"interests": ["media", "media"]},
        {"graduation_year": 2000},
        {"admission_year": 2199},
        {"status": "approved"},
        {"institution": " "},
        {"student_id_url": "javascript:alert(1)"},
    ],
)
def test_invalid_details(client, volunteer_registration, changes):
    payload = {
        **volunteer_registration,
        "volunteer": {**volunteer_registration["volunteer"], **changes},
    }
    response = submit(client, payload)
    assert response.status_code == 422
    assert volunteer_registration["password"] not in response.text


def test_no_bypass_through_general_registration(client, registration, volunteer_registration):
    assert (
        client.post(BASE + "/auth/register", json={**registration, "role": "volunteer"}).status_code
        == 422
    )
    assert submit(client, {**volunteer_registration, "telegram": " "}).status_code == 422
    response = client.post(BASE + "/auth/register", json=volunteer_registration)
    assert response.status_code == 201
    assert response.json()["user"]["volunteer_profile"]["status"] == "pending"
