import json

import pytest
from sqlalchemy import select

from app.models import Application, ApplicationMessage, Attachment, StorageQuota, VolunteerProfile

BASE = "/api/v1"


@pytest.fixture
def actors(client, headers, registration, volunteer_registration, mentor_registration, db_factory):
    result = {"applicant": headers}
    for i, role in enumerate(["volunteer", "other_volunteer", "pending", "stranger", "mentor"]):
        payload = (
            volunteer_registration
            if role in {"volunteer", "other_volunteer", "pending"}
            else mentor_registration
            if role == "mentor"
            else registration
        )
        data = client.post(
            BASE + "/auth/register",
            json={
                **payload,
                "role": "mentor" if role == "mentor" else payload["role"],
                "email": f"{role}@example.com",
                "phone": f"+7999000000{i}",
            },
        ).json()
        result[role] = {"Authorization": f"Bearer {data['access_token']}"}
        if role in {"volunteer", "other_volunteer"}:
            with db_factory() as db:
                db.get(VolunteerProfile, data["user"]["id"]).status = "approved"
                db.commit()
    return result


def create(client, actors, application):
    response = client.post(
        BASE + "/applications",
        headers=actors["applicant"],
        data={"payload": json.dumps(application)},
        files=[("files", ("source.pdf", b"%PDF-1.7 original", "application/pdf"))],
    )
    assert response.status_code == 201, response.text
    return response.json()


def claim(client, actors, item):
    return client.post(
        f"{BASE}/volunteer/applications/{item['id']}/claim", headers=actors["volunteer"]
    )


def test_full_workflow_and_private_draft(client, actors, application, db_factory):
    item = create(client, actors, application)
    url = f"{BASE}/applications/{item['id']}"
    work = f"{BASE}/volunteer/applications/{item['id']}"
    pool = client.get(
        BASE + "/volunteer/applications?scope=available", headers=actors["volunteer"]
    ).json()
    assert pool["total"] == 1
    # Reading the question and original documents is allowed before claiming, conversations are not.
    assert client.get(url, headers=actors["volunteer"]).status_code == 200
    assert (
        client.get(
            url + f"/files/{item['attachments'][0]['id']}", headers=actors["volunteer"]
        ).status_code
        == 200
    )
    assert client.get(url + "/messages", headers=actors["volunteer"]).status_code == 404
    response = claim(client, actors, item)
    assert response.status_code == 200, response.text
    assert response.json()["status"] == "in_progress"
    assert response.json()["assigned_at"].endswith("+00:00")
    assert client.post(work + "/claim", headers=actors["other_volunteer"]).status_code == 409
    assert client.get(url, headers=actors["other_volunteer"]).status_code == 404
    assert (
        client.get(
            BASE + "/volunteer/applications?scope=available", headers=actors["volunteer"]
        ).json()["total"]
        == 0
    )
    saved = client.patch(
        work + "/draft",
        headers=actors["volunteer"],
        json={"text": "Приватный черновик", "version": 0},
    )
    assert saved.status_code == 200, saved.text
    assert saved.json()["version"] == 1
    assert (
        client.patch(
            work + "/draft", headers=actors["volunteer"], json={"text": "stale", "version": 0}
        ).status_code
        == 409
    )
    assert "Приватный" not in client.get(url, headers=actors["applicant"]).text
    assert client.get(work + "/draft", headers=actors["applicant"]).status_code == 403
    assert client.get(work + "/draft", headers=actors["other_volunteer"]).status_code == 404
    assert (
        client.post(work + "/send", headers=actors["volunteer"], data={"version": 1}).status_code
        == 409
    )
    clarify = client.post(
        url + "/messages",
        headers=actors["volunteer"],
        data={"text": "Когда это произошло?", "kind": "clarification"},
    )
    assert clarify.status_code == 201, clarify.text
    assert client.get(url, headers=actors["applicant"]).json()["status"] == "awaiting_response"
    reply = client.post(
        url + "/messages",
        headers=actors["applicant"],
        data={"text": "Вчера"},
        files=[("files", ("detail.pdf", b"%PDF-1.7 clarification", "application/pdf"))],
    )
    assert reply.status_code == 201, reply.text
    assert client.get(url, headers=actors["applicant"]).json()["status"] == "in_progress"
    assert len(client.get(url, headers=actors["applicant"]).json()["attachments"]) == 1
    attachment = reply.json()["attachments"][0]
    assert (
        client.get(url + f"/files/{attachment['id']}", headers=actors["volunteer"]).content
        == b"%PDF-1.7 clarification"
    )
    assert (
        client.get(url + f"/files/{attachment['id']}", headers=actors["stranger"]).status_code
        == 404
    )
    assert (
        client.post(work + "/prepare", headers=actors["volunteer"], json={"version": 0}).status_code
        == 409
    )
    assert (
        client.post(work + "/prepare", headers=actors["volunteer"], json={"version": 1}).json()[
            "status"
        ]
        == "answer_ready"
    )
    assert client.get(url, headers=actors["applicant"]).json()["answer_text"] is None
    sent = client.post(
        work + "/send",
        headers=actors["volunteer"],
        data={"version": 1},
        files=[("files", ("answer.pdf", b"%PDF-1.7 answer", "application/pdf"))],
    )
    assert sent.status_code == 200, sent.text
    assert sent.json()["status"] == "resolved"
    assert sent.json()["answer_text"] == "Приватный черновик"
    assert sent.json()["answered_at"].endswith("+00:00")
    assert (
        client.post(work + "/send", headers=actors["volunteer"], data={"version": 1}).status_code
        == 409
    )
    assert (
        client.patch(
            work + "/draft", headers=actors["volunteer"], json={"text": "overwrite", "version": 1}
        ).status_code
        == 409
    )
    messages = client.get(url + "/messages", headers=actors["applicant"]).json()["items"]
    assert [entry["kind"] for entry in messages] == ["clarification", "message", "answer"]
    assert messages[-1]["attachments"][0]["filename"] == "answer.pdf"
    assert (
        client.get(url + "/history", headers=actors["applicant"]).json()[0]["text"]
        == "Готовый ответ отправлен заявителю"
    )
    assert (
        client.post(
            url + "/messages", headers=actors["applicant"], data={"text": "Спасибо"}
        ).status_code
        == 201
    )
    stats = client.get(BASE + "/volunteer/applications/stats", headers=actors["volunteer"]).json()
    assert stats["resolved"] == stats["total"] == 1
    with db_factory() as db:
        assert db.get(Application, item["id"]).answer_text == "Приватный черновик"
        assert len(db.scalars(select(ApplicationMessage)).all()) == 4


@pytest.mark.parametrize("role", ["applicant", "pending", "stranger", "mentor"])
def test_work_requires_approved_volunteer(client, actors, application, role):
    item = create(client, actors, application)
    for path in [
        "/volunteer/applications",
        "/volunteer/applications/stats",
        f"/volunteer/applications/{item['id']}/draft",
    ]:
        assert client.get(BASE + path, headers=actors[role]).status_code == 403
    assert (
        client.post(
            f"{BASE}/volunteer/applications/{item['id']}/claim", headers=actors[role]
        ).status_code
        == 403
    )


def test_conversation_validation_isolation_and_atomic_files(
    client, actors, application, db_factory
):
    item = create(client, actors, application)
    url = f"{BASE}/applications/{item['id']}"
    assert (
        client.post(
            url + "/messages", headers=actors["applicant"], data={"text": "hello"}
        ).status_code
        == 409
    )
    claim(client, actors, item)
    assert (
        client.post(url + "/messages", headers=actors["applicant"], data={"text": " "}).status_code
        == 422
    )
    assert (
        client.post(
            url + "/messages",
            headers=actors["applicant"],
            data={"text": "hello", "kind": "clarification"},
        ).status_code
        == 409
    )
    assert (
        client.post(
            url + "/messages", headers=actors["applicant"], data={"text": "x" * 5001}
        ).status_code
        == 422
    )
    assert (
        client.post(
            url + "/messages",
            headers=actors["volunteer"],
            data={"text": "hello"},
            files=[("files", ("bad.png", b"bad", "image/png"))],
        ).status_code
        == 422
    )
    for role in ["stranger", "other_volunteer"]:
        assert client.get(url + "/messages", headers=actors[role]).status_code == 404
        assert (
            client.post(url + "/messages", headers=actors[role], data={"text": "hello"}).status_code
            == 404
        )
        assert client.get(url + "/history", headers=actors[role]).status_code == 404
    assert client.get(url + "/messages").status_code == 401
    for i in range(3):
        assert (
            client.post(
                url + "/messages", headers=actors["applicant"], data={"text": f"message {i}"}
            ).status_code
            == 201
        )
    latest = client.get(url + "/messages?limit=2", headers=actors["applicant"]).json()
    assert latest["has_more"] and len(latest["items"]) == 2
    older = client.get(
        url + f"/messages?before={latest['items'][0]['id']}&limit=2", headers=actors["applicant"]
    ).json()
    assert not older["has_more"] and len(older["items"]) == 1
    assert older["items"][0]["text"] == "message 0"
    with db_factory() as db:
        quota = db.get(StorageQuota, 1)
        quota.growth_limit_bytes = quota.uploaded_bytes
        db.commit()
    assert (
        client.post(
            url + "/messages",
            headers=actors["applicant"],
            data={"text": "no room"},
            files=[("files", ("more.pdf", b"%PDF-1.7 no space", "application/pdf"))],
        ).status_code
        == 507
    )
    with db_factory() as db:
        assert len(db.scalars(select(Attachment)).all()) == 1
        assert len(db.scalars(select(ApplicationMessage)).all()) == 3
        profile = db.scalar(select(VolunteerProfile).where(VolunteerProfile.status == "approved"))
        profile.status = "rejected"
        db.commit()
    # Check both possible profiles without depending on row order.
    statuses = [
        client.get(url + "/messages", headers=actors[role]).status_code
        for role in ["volunteer", "other_volunteer"]
    ]
    assert 403 in statuses


def test_draft_edit_after_ready_requires_prepare_again(client, actors, application):
    item = create(client, actors, application)
    claim(client, actors, item)
    url = f"{BASE}/volunteer/applications/{item['id']}"
    assert (
        client.post(url + "/prepare", headers=actors["volunteer"], json={"version": 0}).status_code
        == 409
    )
    assert (
        client.patch(
            url + "/draft", headers=actors["volunteer"], json={"text": "first", "version": 0}
        ).status_code
        == 200
    )
    assert (
        client.post(url + "/prepare", headers=actors["volunteer"], json={"version": 1}).status_code
        == 200
    )
    assert (
        client.patch(
            url + "/draft", headers=actors["volunteer"], json={"text": "second", "version": 1}
        ).status_code
        == 200
    )
    assert (
        client.post(url + "/send", headers=actors["volunteer"], data={"version": 2}).status_code
        == 409
    )


def test_work_queue_search_filter_sort_and_pagination(client, actors, application):
    first = create(client, actors, application)
    second = create(client, actors, {**application, "title": "Возврат товара", "topic": "consumer"})
    url = BASE + "/volunteer/applications"
    listing = client.get(
        url + "?scope=available&topic=consumer", headers=actors["volunteer"]
    ).json()
    assert listing["total"] == 1 and listing["items"][0]["id"] == second["id"]
    assert (
        client.get(
            url + f"?scope=available&q={first['number']}", headers=actors["volunteer"]
        ).json()["total"]
        == 1
    )
    assert (
        client.get(
            url + "?scope=available&sort=oldest&limit=1&offset=1", headers=actors["volunteer"]
        ).json()["items"][0]["id"]
        == second["id"]
    )
    claim(client, actors, first)
    assert client.get(url, headers=actors["volunteer"]).json()["total"] == 1
    assert client.get(url, headers=actors["other_volunteer"]).json()["total"] == 0
