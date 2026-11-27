from datetime import datetime
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text

from app import db


def test_existing_application_and_original_file_survive_work_migration(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'work-migration.db'}")
    monkeypatch.setattr(db, "engine", engine)
    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    command.upgrade(config, "0004")
    with engine.begin() as connection:
        connection.execute(
            text("""INSERT INTO applications
            (id, user_id, number, title, topic, description, actions_taken, status,
             submitted_at, consent_data_at, contact_name, contact_email, contact_phone)
            VALUES ('legacy-app', 'legacy-user', 'IMU-OLD', 'Вопрос', 'labor', 'Описание', '',
            'accepted', '2026-10-01 10:00:00', '2026-10-01 10:00:00', 'Иван', 'old@example.com', '+79990000000')""")
        )
        connection.execute(
            text("""INSERT INTO attachments
            (id, application_id, filename, content_type, size, content)
            VALUES ('legacy-file', 'legacy-app', 'old.pdf', 'application/pdf', 4, :content)"""),
            {"content": b"test"},
        )
    command.upgrade(config, "head")
    with engine.connect() as connection:
        row = connection.execute(
            text(
                "SELECT status, volunteer_id, draft_text, draft_version, updated_at, submitted_at FROM applications WHERE id='legacy-app'"
            )
        ).one()
        assert row[:4] == ("accepted", None, "", 0)
        assert row.updated_at == row.submitted_at
        assert connection.execute(
            text("SELECT content, message_id FROM attachments WHERE id='legacy-file'")
        ).one() == (b"test", None)
        assert (
            connection.execute(
                text("SELECT text FROM application_events WHERE application_id='legacy-app'")
            ).scalar_one()
            == "Обращение зарегистрировано"
        )
    engine.dispose()


@pytest.mark.parametrize("stage", ["columns", "tables", "complete"])
def test_work_migration_resumes_partial_ddl_without_losing_data(tmp_path, monkeypatch, stage):
    engine = create_engine(f"sqlite:///{tmp_path / 'resume.db'}")
    monkeypatch.setattr(db, "engine", engine)
    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    command.upgrade(config, "0004")
    with engine.begin() as connection:
        users = sa.Table("users", sa.MetaData(), autoload_with=connection)
        connection.execute(
            users.insert().values(
                id="saved-user",
                email="saved@example.com",
                phone="+79990001234",
                password_hash="unchanged",
                first_name="Иван",
                last_name="Иванов",
                birth_date=datetime(1990, 1, 1),
                city="Москва",
                role="mentor",
                contact_method="email",
                notifications={},
                consent_data_at=datetime(2026, 1, 1),
                consent_rules_at=datetime(2026, 1, 1),
                email_verified=False,
                phone_verified=False,
                is_active=True,
                created_at=datetime(2026, 1, 1),
                updated_at=datetime(2026, 1, 1),
            )
        )
        applications = sa.Table("applications", sa.MetaData(), autoload_with=connection)
        connection.execute(
            applications.insert().values(
                id="saved-app",
                user_id="saved-user",
                number="IMU-SAVED",
                title="Сохранённый вопрос",
                topic="labor",
                description="Описание",
                actions_taken="",
                status="accepted",
                submitted_at=datetime(2026, 1, 1),
                consent_data_at=datetime(2026, 1, 1),
                contact_name="Иван",
                contact_email="saved@example.com",
                contact_phone="+79990001234",
            )
        )
        files = sa.Table("attachments", sa.MetaData(), autoload_with=connection)
        connection.execute(
            files.insert().values(
                id="saved-file",
                application_id="saved-app",
                filename="saved.pdf",
                content_type="application/pdf",
                size=4,
                content=b"test",
            )
        )
    if stage == "columns":
        # Simulate DDL committed by MySQL/TiDB while the version remains 0004.
        with engine.begin() as connection:
            connection.execute(text("ALTER TABLE applications ADD COLUMN volunteer_id VARCHAR(36)"))
            connection.execute(text("ALTER TABLE applications ADD COLUMN assigned_at DATETIME"))
            connection.execute(text("ALTER TABLE applications ADD COLUMN draft_text TEXT"))
    else:
        command.upgrade(config, "head" if stage == "complete" else "0005")
        with engine.begin() as connection:
            connection.execute(
                text(
                    "UPDATE applications SET draft_text='Сохранённый ответ', draft_version=7, updated_at='2026-11-01 10:00:00' WHERE id='saved-app'"
                )
            )
            messages = sa.Table("application_messages", sa.MetaData(), autoload_with=connection)
            connection.execute(
                messages.insert().values(
                    id="saved-message",
                    application_id="saved-app",
                    sender_id="saved-user",
                    sender_name="Иван",
                    sender_role="applicant",
                    text="Сохранённое сообщение",
                    kind="message",
                    created_at=datetime(2026, 2, 1),
                )
            )
            if stage == "tables":
                connection.execute(text("DROP INDEX ix_application_messages_created_at"))
                connection.execute(text("DROP INDEX ix_application_events_application_id"))
            else:
                connection.execute(
                    text(
                        "UPDATE mentor_profiles SET status='approved', review_note='Сохранить решение' WHERE user_id='saved-user'"
                    )
                )
            connection.execute(text("UPDATE alembic_version SET version_num='0004'"))
    command.upgrade(config, "head")
    with engine.connect() as connection:
        assert (
            connection.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
            == "0006"
        )
        assert (
            connection.execute(
                text("SELECT password_hash FROM users WHERE id='saved-user'")
            ).scalar_one()
            == "unchanged"
        )
        assert (
            connection.execute(
                text("SELECT content FROM attachments WHERE id='saved-file'")
            ).scalar_one()
            == b"test"
        )
        assert (
            connection.execute(
                text("SELECT count(*) FROM application_events WHERE application_id='saved-app'")
            ).scalar_one()
            == 1
        )
        saved = connection.execute(
            text(
                "SELECT draft_text, draft_version, updated_at FROM applications WHERE id='saved-app'"
            )
        ).one()
        if stage == "columns":
            assert saved[:2] == ("", 0)
        else:
            assert saved[:2] == ("Сохранённый ответ", 7)
            assert saved.updated_at.startswith("2026-11-01")
            assert (
                connection.execute(
                    text("SELECT text FROM application_messages WHERE id='saved-message'")
                ).scalar_one()
                == "Сохранённое сообщение"
            )
        if stage == "complete":
            assert connection.execute(
                text("SELECT status, review_note FROM mentor_profiles WHERE user_id='saved-user'")
            ).one() == ("approved", "Сохранить решение")
    application_columns = {
        column["name"]: column for column in sa.inspect(engine).get_columns("applications")
    }
    assert not application_columns["draft_text"]["nullable"]
    assert not application_columns["updated_at"]["nullable"]
    assert "ix_application_messages_created_at" in {
        index["name"] for index in sa.inspect(engine).get_indexes("application_messages")
    }
    assert "fk_applications_volunteer" in {
        key["name"] for key in sa.inspect(engine).get_foreign_keys("applications")
    }
    assert "fk_attachments_message" in {
        key["name"] for key in sa.inspect(engine).get_foreign_keys("attachments")
    }
    engine.dispose()
