"""Add course_materials table for PDF slides and handouts.

Revision ID: 009_course_materials
Revises: 008_quiz_chapter_and_due_date
Create Date: 2026-12-26
"""

import sqlalchemy as sa
from alembic import op

revision = "009_course_materials"
down_revision = "008_quiz_chapter_and_due_date"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "course_materials",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "course_id",
            sa.Integer(),
            sa.ForeignKey("courses.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column(
            "chapter",
            sa.String(length=255),
            nullable=False,
            server_default="",
        ),
        sa.Column("file_url", sa.String(length=1024), nullable=False),
        sa.Column("file_name", sa.String(length=255), nullable=False, server_default=""),
        sa.Column("file_size", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "uploaded_by",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index(
        "ix_course_materials_course_id",
        "course_materials",
        ["course_id"],
    )


def downgrade():
    op.drop_index("ix_course_materials_course_id", table_name="course_materials")
    op.drop_table("course_materials")
