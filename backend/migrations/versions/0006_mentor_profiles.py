"""Mentor registration, professional experience and review status."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.mysql import LONGBLOB

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade():
    if not sa.inspect(op.get_bind()).has_table("mentor_profiles"):
        create_profiles()
    op.execute(
        "INSERT INTO mentor_profiles (user_id, status, submitted_at) "
        "SELECT u.id, 'pending', u.created_at FROM users u "
        "LEFT JOIN mentor_profiles p ON p.user_id = u.id WHERE u.role = 'mentor' AND p.user_id IS NULL"
    )


def create_profiles():
    op.create_table(
        "mentor_profiles",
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


def downgrade():
    op.drop_table("mentor_profiles")
