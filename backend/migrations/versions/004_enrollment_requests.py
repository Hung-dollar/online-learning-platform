"""Keep pending requests separate from approved memberships."""

import sqlalchemy as sa
from alembic import op

revision = "004_enrollment_requests"
down_revision = ("002_learning_tables", "003")
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "enrollment_requests",
        sa.Column("course_id", sa.Integer, sa.ForeignKey("courses.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    )


def downgrade():
    op.drop_table("enrollment_requests")
