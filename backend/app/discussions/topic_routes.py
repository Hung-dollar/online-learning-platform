from functools import partial
import math

from flask import Blueprint, abort, g, request
from sqlalchemy import or_

from app.core.course_access import course_member
from app.core.database import db
from .discussion_models import Discussion, DiscussionReply
from .discussion_schemas import read_post, serialize_topic

topics = Blueprint("topics", __name__)
topic_member = partial(course_member, topic_model=Discussion)


def _parse_optional_int(value: str | None) -> int | None:
    if value is None or value == "":
        return None
    s = value.strip()
    if s.isascii() and s.isdigit():
        return int(s)
    return None


@topics.get("/courses/<int:course_id>/discussions")
@course_member
def list_topics(course_id):
    count = (
        db.select(db.func.count(DiscussionReply.id))
        .where(DiscussionReply.discussion_id == Discussion.id)
        .scalar_subquery()
    )
    base_filter = Discussion.course_id == course_id
    q = (request.args.get("q") or "").strip()
    if q:
        pattern = f"%{q}%"
        base_filter = db.and_(
            base_filter,
            or_(Discussion.title.ilike(pattern), Discussion.content.ilike(pattern)),
        )

    query = (
        db.select(Discussion, count)
        .where(base_filter)
        .order_by(
            Discussion.is_pinned.desc(),
            Discussion.created_at.desc(),
            Discussion.id.desc(),
        )
    )

    page = _parse_optional_int(request.args.get("page"))
    limit = _parse_optional_int(request.args.get("limit"))
    if page is not None or limit is not None:
        safe_page = max(1, page or 1)
        safe_limit = min(100, max(1, limit or 15))
        total = int(
            db.session.scalar(
                db.select(db.func.count(Discussion.id)).where(base_filter)
            )
            or 0
        )
        rows = db.session.execute(
            query.offset((safe_page - 1) * safe_limit).limit(safe_limit)
        ).all()
        return {
            "discussions": [serialize_topic(t, n) for t, n in rows],
            "pagination": {
                "page": safe_page,
                "limit": safe_limit,
                "total": total,
                "total_pages": math.ceil(total / safe_limit) if total > 0 else 1,
            },
        }

    return {"discussions": [serialize_topic(t, n) for t, n in db.session.execute(query)]}


@topics.post("/courses/<int:course_id>/discussions")
@course_member
def create_topic(course_id):
    topic = Discussion(
        course_id=course_id, author_id=g.current_user.id, **read_post("title", "content")
    )
    db.session.add(topic)
    db.session.commit()
    return serialize_topic(topic, 0), 201


@topics.put("/discussions/<int:discussion_id>")
@topic_member
def update_topic(course_id, topic):
    if topic.author_id != g.current_user.id:
        abort(403, description="Chỉ tác giả mới có quyền sửa chủ đề này.")
    fields = read_post("title", "content")
    topic.title = fields["title"]
    topic.content = fields["content"]
    db.session.commit()
    reply_count = int(
        db.session.scalar(
            db.select(db.func.count(DiscussionReply.id)).where(
                DiscussionReply.discussion_id == topic.id
            )
        )
        or 0
    )
    return {"discussion": serialize_topic(topic, reply_count)}, 200


@topics.delete("/discussions/<int:discussion_id>")
@topic_member
def delete_topic(course_id, topic):
    if topic.author_id != g.current_user.id and g.current_user.role not in ("teacher", "admin"):
        abort(403, description="Bạn không có quyền xóa chủ đề này.")
    db.session.delete(topic)
    db.session.commit()
    return {"message": "Đã xóa chủ đề thảo luận"}, 200


@topics.patch("/discussions/<int:discussion_id>/pin")
@topic_member
def pin_topic(course_id, topic):
    if g.current_user.role not in ("teacher", "admin"):
        abort(403, description="Chỉ giáo viên phụ trách hoặc quản trị viên mới có quyền ghim chủ đề.")
    body = request.get_json(silent=True)
    if isinstance(body, dict) and "is_pinned" in body:
        if not isinstance(body["is_pinned"], bool):
            abort(400, description="is_pinned phải là kiểu boolean.")
        topic.is_pinned = body["is_pinned"]
    else:
        topic.is_pinned = not bool(topic.is_pinned)
    db.session.commit()
    reply_count = int(
        db.session.scalar(
            db.select(db.func.count(DiscussionReply.id)).where(
                DiscussionReply.discussion_id == topic.id
            )
        )
        or 0
    )
    return {"discussion": serialize_topic(topic, reply_count)}, 200
