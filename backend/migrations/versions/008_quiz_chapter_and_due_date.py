"""Add chapter and due_at columns to quizzes table.

Revision ID: 008_quiz_chapter_and_due_date
Revises: 007_lecture_chapters
Create Date: 2026-12-26
"""

import sqlalchemy as sa
from alembic import op

revision = "008_quiz_chapter_and_due_date"
down_revision = "007_lecture_chapters"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "quizzes",
        sa.Column(
            "chapter",
            sa.String(length=255),
            nullable=False,
            server_default="",
        ),
    )
    op.add_column(
        "quizzes",
        sa.Column("due_at", sa.DateTime(), nullable=True),
    )


def downgrade():
    op.drop_column("quizzes", "due_at")
    op.drop_column("quizzes", "chapter")
