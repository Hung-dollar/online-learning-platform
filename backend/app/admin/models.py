"""AuditLog model – Contract 5 Rev 001 (TV1)."""

from datetime import datetime, timezone

from app.core.database import db


class AuditLog(db.Model):
    __tablename__ = "audit_logs"

    id = db.Column(db.Integer, primary_key=True)
    actor_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    action = db.Column(db.String(100), nullable=False)
    target_type = db.Column(db.String(50), nullable=False)
    target_id = db.Column(db.Integer, nullable=False)
    created_at = db.Column(
        db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    # Relationship – cho to_dict() lấy actor_email
    actor = db.relationship("User", foreign_keys=[actor_id])

    def to_dict(self):
        """Serialize theo Contract 2 response schema cho GET /api/admin/logs."""
        return {
            "id": self.id,
            "actor_email": self.actor.email if self.actor else None,
            "action": self.action,
            "target": f"{self.target_type}:{self.target_id}",
            "created_at": self.created_at.isoformat(),
        }
