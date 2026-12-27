from datetime import datetime, timezone

from flask import Blueprint, abort, g, jsonify, request

from app.auth.models import User
from app.core.course_access import course_member
from app.core.database import db
from .livekit_service import issue_token
from .video_session import VideoSession

video = Blueprint("video", __name__)


@video.post("/courses/<int:course_id>/video-calls/token")
@course_member
def join_room(course_id):
    if request.get_json(silent=True) != {}:
        abort(400, description="Body phải là đối tượng JSON rỗng.")

    # Serialize concurrent starts even when no video_sessions row exists yet.
    if g.current_user.role in ("teacher", "admin"):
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


@video.get("/courses/<int:course_id>/video-calls/history")
@course_member
def session_history(course_id):
    rows = (
        db.session.query(VideoSession, User.id, User.full_name)
        .join(User, User.id == VideoSession.started_by)
        .filter(VideoSession.course_id == course_id)
        .order_by(VideoSession.started_at.desc(), VideoSession.id.desc())
        .all()
    )
    sessions = []
    for vs, uid, full_name in rows:
        started = vs.started_at
        if started and started.tzinfo is None:
            started = started.replace(tzinfo=timezone.utc)
        ended = vs.ended_at
        if ended and ended.tzinfo is None:
            ended = ended.replace(tzinfo=timezone.utc)
        duration_minutes = (
            max(1, round((ended - started).total_seconds() / 60))
            if started and ended
            else None
        )
        sessions.append(
            {
                "id": vs.id,
                "room_name": vs.room_name,
                "started_by": {"id": uid, "full_name": full_name},
                "started_at": started.isoformat() if started else None,
                "ended_at": ended.isoformat() if ended else None,
                "duration_minutes": duration_minutes,
                "is_active": ended is None,
            }
        )
    return jsonify({"sessions": sessions}), 200
