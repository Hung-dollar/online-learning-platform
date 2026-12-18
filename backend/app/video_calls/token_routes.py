from datetime import datetime, timezone

from flask import Blueprint, abort, g, jsonify, request

from app.core.database import db
from app.core.course_access import course_member
from .video_session import VideoSession
from .livekit_service import issue_token

video = Blueprint("video", __name__)


@video.post("/courses/<int:course_id>/video-calls/token")
@course_member
def join_room(course_id):
    if request.get_json(silent=True) != {}:
        abort(400, description="Body phải là đối tượng JSON rỗng.")

    # Serialize concurrent starts even when no video_sessions row exists yet.
    if g.current_user.role == "teacher":
        courses = db.metadata.tables["courses"]
        db.session.scalar(db.select(courses.c.id).filter_by(id=course_id).with_for_update())

    active = db.session.scalar(
        db.select(VideoSession).filter_by(course_id=course_id, ended_at=None).with_for_update()
    )
    name = f"course_{course_id}"
    payload, created = issue_token(g.current_user, name, active)
    started = datetime.fromtimestamp(created, timezone.utc)
    if not active:
        db.session.add(VideoSession(
            course_id=course_id, room_name=name, started_by=g.current_user.id, started_at=started
        ))
    db.session.commit()
    response = jsonify(payload)
    response.headers["Cache-Control"] = "no-store"
    return response
