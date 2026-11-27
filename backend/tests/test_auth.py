from datetime import timedelta

import pytest
from sqlalchemy import select

from app.models import AuthSession, User, utcnow
from app.security import digest_token, password_hash

PREFIX = "/api/v1"


def auth_headers(response):
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_registration_profile_and_revocable_session(client, registration, db_factory):
    response = client.post(f"{PREFIX}/auth/register", json=registration)
    assert response.status_code == 201
    data = response.json()
    assert response.headers["cache-control"] == "no-store"
    assert data["user"]["phone"] == "+79991234567"
    assert not data["user"]["email_verified"]
    assert data["user"]["created_at"].endswith("+00:00")
    assert "password" not in response.text
    with db_factory() as db:
        user = db.scalar(select(User))
        assert user.password_hash != registration["password"]
        assert password_hash.verify(registration["password"], user.password_hash)
        session = db.scalar(select(AuthSession))
        assert session.token_hash == digest_token(data["access_token"])
        assert session.token_hash != data["access_token"]
        assert user.consent_data_at and user.consent_rules_at
    headers = auth_headers(response)
    assert client.get(f"{PREFIX}/users/me", headers=headers).json()["id"] == data["user"]["id"]
    assert client.post(f"{PREFIX}/auth/logout", headers=headers).status_code == 204
    assert client.get(f"{PREFIX}/users/me", headers=headers).status_code == 401


def test_login_and_independent_sessions(client, registration):
    registered = client.post(f"{PREFIX}/auth/register", json=registration)
    for email, password in [(registration["email"], "wrong"), ("absent@example.com", "wrong")]:
        response = client.post(f"{PREFIX}/auth/login", json={"email": email, "password": password})
        assert response.status_code == 401
        assert response.json()["detail"] == "Неверная почта или пароль"
    logged_in = client.post(
        f"{PREFIX}/auth/login",
        json={"email": "ANNA@example.com", "password": registration["password"]},
    )
    assert logged_in.status_code == 200
    client.post(f"{PREFIX}/auth/logout", headers=auth_headers(registered))
    assert client.get(f"{PREFIX}/users/me", headers=auth_headers(logged_in)).status_code == 200


@pytest.mark.parametrize("field,value", [("email", "ANNA@example.com"), ("phone", "89991234567")])
def test_duplicate_account(client, registration, field, value):
    client.post(f"{PREFIX}/auth/register", json=registration)
    duplicate = {
        **registration,
        "email": "other@example.com",
        "phone": "+79991111111",
        field: value,
    }
    assert client.post(f"{PREFIX}/auth/register", json=duplicate).status_code == 409


@pytest.mark.parametrize(
    "changes",
    [
        {"password": "short"},
        {"password": "abcdefgh"},
        {"birth_date": "2999-01-01"},
        {"consent_data": False},
        {"consent_rules": False},
        {"first_name": "  "},
        {"email": "bad"},
        {"phone": "not-a-phone"},
        {"role": "admin"},
        {"is_active": True},
        {"contact_method": "telegram"},
        {"email_verified": True},
    ],
)
def test_invalid_registration_does_not_expose_inputs(client, registration, changes):
    payload = {**registration, **changes}
    response = client.post(f"{PREFIX}/auth/register", json=payload)
    assert response.status_code == 422
    assert payload["password"] not in response.text
    for error in response.json()["detail"]:
        assert "input" not in error
        assert "ctx" not in error


def test_profile_patch_persists_and_limits_fields(client, registration):
    headers = auth_headers(client.post(f"{PREFIX}/auth/register", json=registration))
    patch = {"city": "Казань", "telegram": "@anna", "contact_method": "telegram"}
    assert client.patch(f"{PREFIX}/users/me", json=patch, headers=headers).status_code == 200
    assert client.get(f"{PREFIX}/users/me", headers=headers).json()["city"] == "Казань"
    for payload in [
        {"role": "mentor"},
        {"email": "other@example.com"},
        {"city": None},
        {"telegram": None},
    ]:
        assert client.patch(f"{PREFIX}/users/me", json=payload, headers=headers).status_code == 422


def test_profile_isolation(client, registration):
    first = auth_headers(client.post(f"{PREFIX}/auth/register", json=registration))
    second = auth_headers(
        client.post(
            f"{PREFIX}/auth/register",
            json={**registration, "email": "other@example.com", "phone": "+79991111111"},
        )
    )
    client.patch(f"{PREFIX}/users/me", json={"city": "Казань"}, headers=first)
    assert client.get(f"{PREFIX}/users/me", headers=second).json()["city"] == "Москва"


def test_expired_session_and_disabled_user(client, registration, db_factory):
    response = client.post(f"{PREFIX}/auth/register", json=registration)
    headers = auth_headers(response)
    with db_factory() as db:
        session = db.get(AuthSession, digest_token(response.json()["access_token"]))
        session.expires_at = utcnow() - timedelta(seconds=1)
        db.commit()
    assert client.get(f"{PREFIX}/users/me", headers=headers).status_code == 401
    with db_factory() as db:
        db.scalar(select(User)).is_active = False
        db.commit()
    assert (
        client.post(
            f"{PREFIX}/auth/login",
            json={"email": registration["email"], "password": registration["password"]},
        ).status_code
        == 401
    )


@pytest.mark.parametrize(
    "headers", [{}, {"Authorization": "Bearer invalid"}, {"Authorization": "Basic abc"}]
)
def test_profile_requires_valid_session(client, headers):
    assert client.get(f"{PREFIX}/users/me", headers=headers).status_code == 401


def test_health_and_cors(client):
    assert client.get(f"{PREFIX}/health/live").json() == {"status": "ok"}
    assert client.get(f"{PREFIX}/health/ready").status_code == 200
    response = client.options(
        f"{PREFIX}/users/me",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "PATCH",
            "Access-Control-Request-Headers": "authorization,content-type",
        },
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
