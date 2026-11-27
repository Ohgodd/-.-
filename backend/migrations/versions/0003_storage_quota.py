"""Fixed project baseline and persistent shared upload budget."""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade():
    quota = op.create_table(
        "storage_quota",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("baseline_project_bytes", sa.BigInteger(), nullable=False),
        sa.Column("growth_limit_bytes", sa.BigInteger(), nullable=False),
        sa.Column("uploaded_bytes", sa.BigInteger(), nullable=False),
    )
    op.bulk_insert(
        quota,
        [
            {
                "id": 1,
                "baseline_project_bytes": 289_751_218,
                "growth_limit_bytes": 1_073_741_824,
                "uploaded_bytes": 0,
            }
        ],
    )


def downgrade():
    op.drop_table("storage_quota")
