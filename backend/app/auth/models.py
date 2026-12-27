"""User model – Contract 5 Rev 001 (TV1)."""

from datetime import datetime, timezone

from app.core.database import db


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(255), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(256), nullable=False)
    full_name = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="learner")
    is_banned = db.Column(
        db.Boolean, nullable=False, default=False, server_default=db.false()
    )
    session_version = db.Column(
        db.Integer, nullable=False, default=1, server_default="1"
    )
    created_at = db.Column(
        db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    def to_dict(self):
        """Serialize theo Contract 2 response schema."""
        return {
            "id": self.id,
            "email": self.email,
            "full_name": self.full_name,
            "role": self.role,
            "is_banned": bool(self.is_banned),
        }
