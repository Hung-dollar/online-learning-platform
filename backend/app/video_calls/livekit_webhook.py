"""Machine-to-machine endpoint, isolated from cookie-authenticated Flask routes."""

from datetime import datetime, timezone

from flask import Flask, abort, request

from app.core.database import db
from app.core.errors import register_error_handlers
from .video_session import VideoSession
from .livekit_service import verify_event


def create_webhook(backend):
    hook = Flask(__name__, static_folder=None)
    register_error_handlers(hook)

    @hook.post("/", strict_slashes=False)
    def receive():
        event = verify_event(request.get_data(), request.headers.get("Authorization", ""))
        if event.event != "room_finished":
            return "", 204
        if not event.room.name or not 0 < event.room.creation_time <= event.created_at <= 253402300799:
            abort(400)
        # Match this room generation only. Retries must never end a later class.
        with backend.app_context():
            db.session.execute(
                db.update(VideoSession)
                .where(
                    VideoSession.room_name == event.room.name,
                    VideoSession.started_at == datetime.fromtimestamp(event.room.creation_time, timezone.utc),
                    VideoSession.ended_at.is_(None),
                )
                .values(ended_at=datetime.fromtimestamp(event.created_at, timezone.utc))
            )
            db.session.commit()
        return "", 204

    return hook
