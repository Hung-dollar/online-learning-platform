"""Add users.session_version and lecture_studies table for security and study tracking.

Revision ID: 010_security_and_study_tracking
Revises: 009_course_materials
Create Date: 2026-12-26
"""

import sqlalchemy as sa
from alembic import op

revision = "010_security_and_study_tracking"
down_revision = "009_course_materials"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "users",
        sa.Column(
            "session_version",
            sa.Integer(),
            nullable=False,
            server_default="1",
        ),
    )
    op.create_table(
        "lecture_studies",
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "lecture_id",
            sa.Integer(),
            sa.ForeignKey("lectures.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "started_at",
            sa.DateTime(),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "accumulated_seconds",
            sa.Integer(),
            nullable=False,
            server_default="0",
        ),
        sa.PrimaryKeyConstraint("user_id", "lecture_id"),
    )
    op.create_index(
        "ix_lecture_studies_lecture_id",
        "lecture_studies",
        ["lecture_id"],
    )


def downgrade():
    op.drop_index("ix_lecture_studies_lecture_id", table_name="lecture_studies")
    op.drop_table("lecture_studies")
    op.drop_column("users", "session_version")
