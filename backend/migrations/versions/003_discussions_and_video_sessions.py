"""Discussions, replies and video sessions (TV3)."""

import sqlalchemy as sa
from alembic import op

revision = "003"
# TV2 has no revision in this checkout. Rebase onto its actual ID before merging.
down_revision = "001_core_tables"
branch_labels = None
depends_on = None


def reference(name, target):
    return sa.Column(name, sa.Integer, sa.ForeignKey(target, ondelete="CASCADE"),
                     nullable=False, index=True)


def timestamp(name):
    return sa.Column(name, sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now())


def upgrade():
    op.create_table(
        "discussions",
        sa.Column("id", sa.Integer, primary_key=True),
        reference("course_id", "courses.id"),
        reference("author_id", "users.id"),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("content", sa.Text, nullable=False),
        timestamp("created_at"),
    )
    op.create_table(
        "discussion_replies",
        sa.Column("id", sa.Integer, primary_key=True),
        reference("discussion_id", "discussions.id"),
        reference("author_id", "users.id"),
        sa.Column("content", sa.Text, nullable=False),
        timestamp("created_at"),
    )
    op.create_table(
        "video_sessions",
        sa.Column("id", sa.Integer, primary_key=True),
        reference("course_id", "courses.id"),
        sa.Column("room_name", sa.String(255), nullable=False),
        reference("started_by", "users.id"),
        timestamp("started_at"),
        sa.Column("ended_at", sa.DateTime(timezone=True)),
    )


def downgrade():
    op.drop_table("video_sessions")
    op.drop_table("discussion_replies")
    op.drop_table("discussions")
