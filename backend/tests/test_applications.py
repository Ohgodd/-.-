import base64
import json
from datetime import UTC, datetime, timedelta

import jwt
import pytest
from sqlalchemy import select

from app.config import get_settings
from app.models import Application, Attachment

BASE = "/api/v1"


def submit(client, headers, payload, files=None):
    return client.post(
        f"{BASE}/applications", headers=headers, data={"payload": json.dumps(payload)}, files=files
    )


def test_application_full_cycle_persistence_and_isolation(
    client, headers, application, registration, db_factory
):
    pdf = b"%PDF-1.7\nexample document"
    response = submit(
        client, headers, application, [("files", ("договор.pdf", pdf, "application/pdf"))]
    )
    assert response.status_code == 201, response.text
    item = response.json()
    assert item["status"] == "accepted"
    assert item["number"].startswith(f"IMU-{datetime.now(UTC).year}-")
    assert item["title"] == application["title"]
    assert item["submitted_at"].endswith("+00:00")
    assert item["contact_email"] == registration["email"]
    assert len(item["attachments"]) == 1
    assert "content" not in item["attachments"][0]
    with db_factory() as db:
        assert db.get(Application, item["id"]).description == application["description"]
        assert db.scalar(select(Attachment)).content == pdf
    listing = client.get(f"{BASE}/applications", headers=headers).json()
    assert listing["total"] == 1 and listing["items"][0] == item
    assert client.get(f"{BASE}/applications/{item['id']}", headers=headers).json() == item
    url = f"{BASE}/applications/{item['id']}/files/{item['attachments'][0]['id']}"
    download = client.get(url, headers=headers)
    assert download.content == pdf
    assert download.headers["content-disposition"].startswith("attachment;")
    assert download.headers["x-content-type-options"] == "nosniff"
    other = client.post(
        f"{BASE}/auth/register",
        json={**registration, "email": "other@example.com", "phone": "+79990000000"},
    ).json()
    other_headers = {"Authorization": f"Bearer {other['access_token']}"}
    assert client.get(f"{BASE}/applications", headers=other_headers).json()["total"] == 0
    assert client.get(f"{BASE}/applications/{item['id']}", headers=other_headers).status_code == 404
    assert client.get(url, headers=other_headers).status_code == 404
    assert client.get(url).status_code == 401
    assert (
        client.patch(
            f"{BASE}/applications/{item['id']}", headers=headers, json={"status": "resolved"}
        ).status_code
        == 405
    )


@pytest.mark.parametrize(
    "changes",
    [
        {"title": " "},
        {"title": "a" * 101},
        {"description": " "},
        {"description": "a" * 2001},
        {"actions_taken": "a" * 501},
        {"topic": "invalid"},
        {"consent_data": False},
        {"status": "resolved"},
        {"user_id": "other"},
    ],
)
def test_application_validation(client, headers, application, changes):
    assert submit(client, headers, {**application, **changes}).status_code == 422
    assert client.get(f"{BASE}/applications", headers=headers).json()["total"] == 0


def test_invalid_files_are_atomic(client, headers, application, db_factory):
    files = [
        ("files", ("ok.pdf", b"%PDF-1.7\nhello", "application/pdf")),
        ("files", ("fake.jpg", b"actually not a jpeg", "image/jpeg")),
    ]
    assert submit(client, headers, application, files).status_code == 422
    for files in [
        [("files", ("script.exe", b"executable", "application/pdf"))],
        [("files", ("empty.pdf", b"", "application/pdf"))],
        [("files", ("fake.png", b"not a png", "image/png"))],
        [("files", ("large.pdf", b"%PDF-" + b"a" * (5 * 1024 * 1024), "application/pdf"))],
        [("files", (f"{i}.pdf", b"%PDF-1.7", "application/pdf")) for i in range(6)],
    ]:
        assert submit(client, headers, application, files).status_code == 422
    with db_factory() as db:
        assert db.scalar(select(Application)) is None
        assert db.scalar(select(Attachment)) is None


def test_five_mib_file_limit_and_private_download(client, headers, application):
    from app.applications import MAX_FILE_SIZE

    content = b"%PDF-1.7\n" + b"x" * (MAX_FILE_SIZE - len(b"%PDF-1.7\n"))
    accepted = submit(
        client, headers, application, [("files", ("limit.pdf", content, "application/pdf"))]
    )
    assert accepted.status_code == 201, accepted.text
    item = accepted.json()
    assert item["attachments"][0]["size"] == 5 * 1024 * 1024
    url = f"{BASE}/applications/{item['id']}/files/{item['attachments'][0]['id']}"
    assert client.get(url, headers=headers).content == content
    rejected = submit(
        client, headers, application, [("files", ("over.pdf", content + b"x", "application/pdf"))]
    )
    assert rejected.status_code == 422
    assert "5 МБ" in rejected.json()["detail"]
    assert client.get(f"{BASE}/applications", headers=headers).json()["total"] == 1


def test_png_upload_metadata_and_private_download(client, headers, application, registration):
    png = base64.b64decode(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII="
    )
    response = submit(
        client,
        headers,
        application,
        [("files", ("фотография.PNG", png, "application/octet-stream"))],
    )
    assert response.status_code == 201, response.text
    item = response.json()
    attachment = item["attachments"][0]
    assert attachment["content_type"] == "image/png"
    assert attachment["size"] == len(png)
    url = f"{BASE}/applications/{item['id']}/files/{attachment['id']}"
    assert client.get(url, headers=headers).content == png
    assert client.get(url).status_code == 401
    auth = client.post(
        f"{BASE}/auth/register",
        json={**registration, "email": "other@example.com", "phone": "+79990000000"},
    ).json()
    assert (
        client.get(url, headers={"Authorization": f"Bearer {auth['access_token']}"}).status_code
        == 404
    )


def test_search_filters_pagination_stats_and_unique_numbers(
    client, headers, application, db_factory
):
    first = submit(client, headers, application).json()
    second = submit(
        client, headers, {**application, "title": "Возврат товара", "topic": "consumer"}
    ).json()
    assert first["number"] != second["number"]
    with db_factory() as db:
        db.get(Application, first["id"]).status = "in_progress"
        db.commit()
    stats = client.get(f"{BASE}/applications/stats", headers=headers).json()
    assert stats == {
        "total": 2,
        "accepted": 1,
        "in_progress": 1,
        "awaiting_response": 0,
        "answer_ready": 0,
        "resolved": 0,
    }
    for q in ["Возврат", second["number"]]:
        assert (
            client.get(f"{BASE}/applications", headers=headers, params={"q": q}).json()["items"][0][
                "id"
            ]
            == second["id"]
        )
    assert client.get(f"{BASE}/applications?q=%25", headers=headers).json()["total"] == 0
    assert (
        client.get(f"{BASE}/applications?status=in_progress", headers=headers).json()["total"] == 1
    )
    assert (
        len(client.get(f"{BASE}/applications?limit=1&offset=1", headers=headers).json()["items"])
        == 1
    )


@pytest.mark.parametrize("role", ["volunteer", "mentor"])
def test_other_roles_cannot_use_applicant_api(
    client, registration, volunteer_registration, mentor_registration, application, role
):
    auth = client.post(
        f"{BASE}/auth/register",
        json=volunteer_registration if role == "volunteer" else mentor_registration,
    ).json()
    headers = {"Authorization": f"Bearer {auth['access_token']}"}
    assert submit(client, headers, application).status_code == 403
    for path in [
        "/applications",
        "/applications/stats",
        "/applications/missing",
        "/applications/missing/files/missing",
    ]:
        assert client.get(BASE + path, headers=headers).status_code == 403


def test_jwt_signature_claims_and_expiry(client, headers):
    token = headers["Authorization"].split()[1]
    settings = get_settings()
    secret = settings.jwt_secret.get_secret_value()
    claims = jwt.decode(
        token,
        secret,
        algorithms=["HS256"],
        issuer=settings.jwt_issuer,
        audience=settings.jwt_audience,
    )
    assert all(key in claims for key in ["sub", "exp", "iat", "jti", "iss", "aud"])
    forged = jwt.encode(claims, "wrong-secret-which-is-long-enough-12345", algorithm="HS256")
    expired = jwt.encode(
        {**claims, "exp": datetime.now(UTC) - timedelta(minutes=1)}, secret, algorithm="HS256"
    )
    wrong_audience = jwt.encode({**claims, "aud": "other"}, secret, algorithm="HS256")
    for invalid in [forged, expired, wrong_audience]:
        assert (
            client.get(
                f"{BASE}/users/me", headers={"Authorization": f"Bearer {invalid}"}
            ).status_code
            == 401
        )
