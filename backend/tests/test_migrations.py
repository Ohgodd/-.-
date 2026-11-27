from datetime import date
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import Session

from app import db
from app.models import User


def test_migration_upgrade_and_downgrade(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'migration.db'}")
    monkeypatch.setattr(db, "engine", engine)
    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    command.upgrade(config, "head")
    with engine.connect() as connection:
        assert connection.execute(
            text(
                "SELECT baseline_project_bytes, growth_limit_bytes, uploaded_bytes FROM storage_quota WHERE id=1"
            )
        ).one() == (289_751_218, 1_073_741_824, 0)
    assert {"users", "auth_sessions", "applications", "attachments"}.issubset(
        inspect(engine).get_table_names()
    )
    assert {"email", "phone"} == {
        item["column_names"][0] for item in inspect(engine).get_unique_constraints("users")
    }
    command.downgrade(config, "base")
    assert "users" not in inspect(engine).get_table_names()
    engine.dispose()


def test_existing_volunteers_are_backfilled_pending(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'existing.db'}")
    monkeypatch.setattr(db, "engine", engine)
    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    command.upgrade(config, "0003")
    with Session(engine) as session:
        session.add(
            User(
                id="existing-volunteer",
                email="old@example.com",
                phone="+79991111111",
                password_hash="existing-hash",
                first_name="Иван",
                last_name="Иванов",
                birth_date=date(2000, 1, 1),
                city="Москва",
                role="volunteer",
                contact_method="email",
                notifications={},
            )
        )
        session.commit()
    command.upgrade(config, "head")
    with engine.connect() as connection:
        assert connection.execute(
            text(
                "SELECT status, details FROM volunteer_profiles WHERE user_id='existing-volunteer'"
            )
        ).one() == ("pending", None)
        assert (
            connection.execute(
                text("SELECT password_hash FROM users WHERE id='existing-volunteer'")
            ).scalar_one()
            == "existing-hash"
        )
    engine.dispose()
