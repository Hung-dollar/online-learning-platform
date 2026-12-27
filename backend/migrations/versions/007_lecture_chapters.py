"""Add chapter column to lectures table.

Revision ID: 007_lecture_chapters
Revises: 006_quiz_timer_and_moderation
Create Date: 2026-12-26
"""

import sqlalchemy as sa
from alembic import op

revision = "007_lecture_chapters"
down_revision = "006_quiz_timer_and_moderation"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "lectures",
        sa.Column(
            "chapter",
            sa.String(length=255),
            nullable=False,
            server_default="",
        ),
    )


def downgrade():
    op.drop_column("lectures", "chapter")
