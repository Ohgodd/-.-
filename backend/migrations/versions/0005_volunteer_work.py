"""Volunteer assignment, replies and private application conversations."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.mysql import DATETIME, MEDIUMTEXT

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def columns(table):
    return {column["name"]: column for column in sa.inspect(op.get_bind()).get_columns(table)}


def ensure_index(name, table, names):
    if name not in {index["name"] for index in sa.inspect(op.get_bind()).get_indexes(table)}:
        op.create_index(name, table, names)


def ensure_foreign_key(name, table, target, local_columns, remote_columns, **kwargs):
    if name not in {key["name"] for key in sa.inspect(op.get_bind()).get_foreign_keys(table)}:
        with op.batch_alter_table(table) as batch:
            batch.create_foreign_key(name, target, local_columns, remote_columns, **kwargs)


def upgrade():
    # MySQL/TiDB DDL can survive a failed migration without advancing alembic_version.
    # Inspect each object on retry; never stamp past missing schema or erase existing data.
    existing = columns("applications")
    additions = [
        sa.Column("volunteer_id", sa.String(36)),
        sa.Column("assigned_at", sa.DateTime()),
        sa.Column("updated_at", sa.DateTime()),
        # Backfill before NOT NULL, avoiding expression defaults on TEXT in TiDB.
        sa.Column("draft_text", sa.Text().with_variant(MEDIUMTEXT(), "mysql")),
        sa.Column("draft_version", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("answer_text", sa.Text().with_variant(MEDIUMTEXT(), "mysql")),
        sa.Column("answered_at", sa.DateTime()),
    ]
    with op.batch_alter_table("applications") as batch:
        for column in additions:
            if column.name not in existing:
                batch.add_column(column)
    op.execute("UPDATE applications SET updated_at = submitted_at WHERE updated_at IS NULL")
    op.execute("UPDATE applications SET draft_text = '' WHERE draft_text IS NULL")
    existing = columns("applications")
    with op.batch_alter_table("applications") as batch:
        for name, datatype in [
            ("updated_at", sa.DateTime()),
            ("draft_text", sa.Text().with_variant(MEDIUMTEXT(), "mysql")),
        ]:
            if existing[name]["nullable"]:
                batch.alter_column(name, existing_type=datatype, nullable=False)
    ensure_foreign_key(
        "fk_applications_volunteer", "applications", "users", ["volunteer_id"], ["id"]
    )
    ensure_index("ix_applications_volunteer_id", "applications", ["volunteer_id"])
    if not sa.inspect(op.get_bind()).has_table("application_messages"):
        create_messages()
    ensure_index(
        "ix_application_messages_application_id", "application_messages", ["application_id"]
    )
    ensure_index("ix_application_messages_created_at", "application_messages", ["created_at"])
    if not sa.inspect(op.get_bind()).has_table("application_events"):
        create_events()
    ensure_index("ix_application_events_application_id", "application_events", ["application_id"])
    op.execute(
        "INSERT INTO application_events (id, application_id, text, created_at) "
        "SELECT a.id, a.id, 'Обращение зарегистрировано', a.submitted_at FROM applications a "
        "LEFT JOIN application_events e ON e.id = a.id WHERE e.id IS NULL"
    )
    if "message_id" not in columns("attachments"):
        with op.batch_alter_table("attachments") as batch:
            batch.add_column(sa.Column("message_id", sa.String(36)))
    ensure_foreign_key(
        "fk_attachments_message",
        "attachments",
        "application_messages",
        ["message_id"],
        ["id"],
        ondelete="CASCADE",
    )
    ensure_index("ix_attachments_message_id", "attachments", ["message_id"])


def create_messages():
    op.create_table(
        "application_messages",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "application_id",
            sa.String(36),
            sa.ForeignKey("applications.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("sender_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("sender_name", sa.String(161), nullable=False),
        sa.Column("sender_role", sa.String(20), nullable=False),
        sa.Column("text", sa.Text().with_variant(MEDIUMTEXT(), "mysql"), nullable=False),
        sa.Column("kind", sa.String(24), nullable=False),
        sa.Column(
            "created_at", sa.DateTime().with_variant(DATETIME(fsp=6), "mysql"), nullable=False
        ),
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
    )


def create_events():
    op.create_table(
        "application_events",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "application_id",
            sa.String(36),
            sa.ForeignKey("applications.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("text", sa.String(500), nullable=False),
        sa.Column(
            "created_at", sa.DateTime().with_variant(DATETIME(fsp=6), "mysql"), nullable=False
        ),
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
    )


def downgrade():
    with op.batch_alter_table("attachments") as batch:
        batch.drop_index("ix_attachments_message_id")
        batch.drop_constraint("fk_attachments_message", type_="foreignkey")
        batch.drop_column("message_id")
    op.drop_table("application_events")
    op.drop_table("application_messages")
    with op.batch_alter_table("applications") as batch:
        batch.drop_index("ix_applications_volunteer_id")
        batch.drop_constraint("fk_applications_volunteer", type_="foreignkey")
        for column in [
            "volunteer_id",
            "assigned_at",
            "updated_at",
            "draft_text",
            "draft_version",
            "answer_text",
            "answered_at",
        ]:
            batch.drop_column(column)
