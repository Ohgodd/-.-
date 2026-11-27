from pathlib import Path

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
