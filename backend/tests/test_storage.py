from unittest.mock import patch

from sqlalchemy import select

from app.models import Application, Attachment, StorageQuota
from app.storage import project_size
from tests.test_applications import submit


def set_budget(db_factory, limit):
    with db_factory() as db:
        db.get(StorageQuota, 1).growth_limit_bytes = limit
        db.commit()


def test_project_size_counts_nested_files(tmp_path):
    (tmp_path / "one.bin").write_bytes(b"123")
    (tmp_path / "nested").mkdir()
    (tmp_path / "nested" / "two.bin").write_bytes(b"12345")
    assert project_size(tmp_path) == 8


def test_private_pytest_cache_is_excluded_from_project_storage(tmp_path):
    cache = tmp_path / "backend" / ".pytest_cache"
    cache.mkdir(parents=True)
    (cache / "nodes").write_bytes(b"test-only cache")
    (tmp_path / "actual.bin").write_bytes(b"123")
    assert project_size(tmp_path) == 3


def test_upload_cannot_cross_budget_and_rejection_is_atomic(
    client, headers, application, db_factory
):
    set_budget(db_factory, 20)
    pdf = b"%PDF-1.7\n" + b"a" * 12
    assert (
        submit(
            client, headers, application, [("files", ("large.pdf", pdf, "application/pdf"))]
        ).status_code
        == 507
    )
    with db_factory() as db:
        assert db.scalar(select(Application)) is None
        assert db.scalar(select(Attachment)) is None
        assert db.get(StorageQuota, 1).uploaded_bytes == 0


def test_exact_boundary_then_upload_blocked_but_text_allowed(
    client, headers, application, db_factory
):
    pdf = b"%PDF-1.7"
    set_budget(db_factory, len(pdf))
    assert (
        submit(
            client, headers, application, [("files", ("one.pdf", pdf, "application/pdf"))]
        ).status_code
        == 201
    )
    # Status uses persisted counter in another session; no in-memory reset.
    status = client.get("/api/v1/applications/upload-quota", headers=headers)
    assert status.status_code == 200
    assert status.json()["uploads_allowed"] is False
    assert status.json()["remaining_bytes"] == 0
    assert (
        submit(
            client, headers, application, [("files", ("two.pdf", pdf, "application/pdf"))]
        ).status_code
        == 507
    )
    assert submit(client, headers, application).status_code == 201
    with db_factory() as db:
        assert db.get(StorageQuota, 1).uploaded_bytes == len(pdf)
        assert len(db.scalars(select(Attachment)).all()) == 1


def test_multiple_files_share_budget(client, headers, application, db_factory):
    pdf = b"%PDF-1.7"
    set_budget(db_factory, len(pdf) * 2 - 1)
    files = [("files", (f"{i}.pdf", pdf, "application/pdf")) for i in range(2)]
    assert submit(client, headers, application, files).status_code == 507


def test_folder_growth_is_counted_with_uploads(client, headers, application, db_factory, tmp_path):
    set_budget(db_factory, 25)
    (tmp_path / "growth.bin").write_bytes(b"x" * 20)
    assert (
        submit(
            client, headers, application, [("files", ("one.pdf", b"%PDF-1.7", "application/pdf"))]
        ).status_code
        == 507
    )
    (tmp_path / "growth.bin").write_bytes(b"x" * 25)
    assert (
        client.get("/api/v1/applications/upload-quota", headers=headers).json()["uploads_allowed"]
        is False
    )


def test_counter_rolls_back_if_application_commit_fails(client, headers, application, db_factory):
    from sqlalchemy.orm import Session

    with patch.object(Session, "commit", side_effect=RuntimeError("failed write")):
        try:
            submit(
                client,
                headers,
                application,
                [("files", ("one.pdf", b"%PDF-1.7", "application/pdf"))],
            )
        except RuntimeError:
            pass
    with db_factory() as db:
        assert db.get(StorageQuota, 1).uploaded_bytes == 0
        assert db.scalar(select(Attachment)) is None


def test_scan_failure_blocks_files_only(client, headers, application):
    with patch("app.storage.project_size", side_effect=PermissionError("denied")):
        assert (
            submit(
                client,
                headers,
                application,
                [("files", ("one.pdf", b"%PDF-1.7", "application/pdf"))],
            ).status_code
            == 503
        )
        assert submit(client, headers, application).status_code == 201


def test_quota_requires_authentication(client):
    assert client.get("/api/v1/applications/upload-quota").status_code == 401
