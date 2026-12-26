"""Add server-side quiz timer columns and discussion pinning.

Phase 2 – Rev 006.

Revision ID: 006_quiz_timer_and_moderation
Revises: 005_lecture_completions
Create Date: 2026-12-25
"""

import sqlalchemy as sa
from alembic import op

revision = "006_quiz_timer_and_moderation"
down_revision = "005_lecture_completions"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "quiz_attempts",
        sa.Column("started_at", sa.DateTime(), nullable=True),
    )
    op.add_column(
        "quiz_attempts",
        sa.Column(
            "status",
            sa.String(length=20),
            nullable=False,
            server_default="submitted",
        ),
    )
    op.add_column(
        "discussions",
        sa.Column(
            "is_pinned",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )


def downgrade():
    op.drop_column("discussions", "is_pinned")
    op.drop_column("quiz_attempts", "status")
    op.drop_column("quiz_attempts", "started_at")
