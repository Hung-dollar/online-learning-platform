"""Add users.is_banned column for admin account moderation.

Revision ID: 011_user_ban_status
Revises: 010_security_and_study_tracking
Create Date: 2026-12-26
"""

import sqlalchemy as sa
from alembic import op

revision = "011_user_ban_status"
down_revision = "010_security_and_study_tracking"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "users",
        sa.Column(
            "is_banned",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )


def downgrade():
    op.drop_column("users", "is_banned")
