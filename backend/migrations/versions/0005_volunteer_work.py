"""Volunteer assignment, replies and private application conversations."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.mysql import DATETIME, MEDIUMTEXT

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("applications") as batch:
        batch.add_column(sa.Column("volunteer_id", sa.String(36)))
        batch.create_foreign_key("fk_applications_volunteer", "users", ["volunteer_id"], ["id"])
        batch.create_index("ix_applications_volunteer_id", ["volunteer_id"])
        batch.add_column(sa.Column("assigned_at", sa.DateTime()))
        batch.add_column(sa.Column("updated_at", sa.DateTime()))
        batch.add_column(
            sa.Column(
                "draft_text",
                sa.Text().with_variant(MEDIUMTEXT(), "mysql"),
                nullable=False,
                server_default=sa.text("('')"),
            )
        )
        batch.add_column(
            sa.Column("draft_version", sa.Integer(), nullable=False, server_default="0")
        )
        batch.add_column(sa.Column("answer_text", sa.Text().with_variant(MEDIUMTEXT(), "mysql")))
        batch.add_column(sa.Column("answered_at", sa.DateTime()))
    op.execute("UPDATE applications SET updated_at = submitted_at")
    with op.batch_alter_table("applications") as batch:
        batch.alter_column("updated_at", existing_type=sa.DateTime(), nullable=False)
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
    op.create_index(
        "ix_application_messages_application_id", "application_messages", ["application_id"]
    )
    op.create_index("ix_application_messages_created_at", "application_messages", ["created_at"])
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
    op.create_index(
        "ix_application_events_application_id", "application_events", ["application_id"]
    )
    op.execute(
        "INSERT INTO application_events (id, application_id, text, created_at) SELECT id, id, 'Обращение зарегистрировано', submitted_at FROM applications"
    )
    with op.batch_alter_table("attachments") as batch:
        batch.add_column(sa.Column("message_id", sa.String(36)))
        batch.create_foreign_key(
            "fk_attachments_message",
            "application_messages",
            ["message_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch.create_index("ix_attachments_message_id", ["message_id"])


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
