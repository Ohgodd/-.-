"""Volunteer applications with server-managed approval status."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.mysql import LONGBLOB

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "volunteer_profiles",
        sa.Column(
            "user_id",
            sa.String(36),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("details", sa.JSON(), nullable=True),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("submitted_at", sa.DateTime(), nullable=False),
        sa.Column("reviewed_at", sa.DateTime()),
        sa.Column("review_note", sa.String(1000)),
        sa.Column("proof_filename", sa.String(255)),
        sa.Column("proof_content_type", sa.String(100)),
        sa.Column("proof_size", sa.Integer()),
        sa.Column("proof_content", sa.LargeBinary().with_variant(LONGBLOB(), "mysql")),
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
    )
    op.execute(
        sa.text(
            "INSERT INTO volunteer_profiles (user_id, status, submitted_at) SELECT id, 'pending', created_at FROM users WHERE role = 'volunteer'"
        )
    )


def downgrade():
    op.drop_table("volunteer_profiles")
