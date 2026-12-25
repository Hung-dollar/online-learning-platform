"""Add lecture_completions table for course progress tracking.

Phase 2 – Rev 005.

Revision ID: 005_lecture_completions
Revises: 004_enrollment_requests
Create Date: 2026-12-25
"""

import sqlalchemy as sa
from alembic import op

revision = "005_lecture_completions"
down_revision = "004_enrollment_requests"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "lecture_completions",
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("lecture_id", sa.Integer(), nullable=False),
        sa.Column(
            "completed_at",
            sa.DateTime(),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["lecture_id"], ["lectures.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("user_id", "lecture_id"),
    )
    op.create_index(
        "ix_lecture_completions_lecture_id",
        "lecture_completions",
        ["lecture_id"],
    )


def downgrade():
    op.drop_index(
        "ix_lecture_completions_lecture_id", table_name="lecture_completions"
    )
    op.drop_table("lecture_completions")
