from flask import Blueprint, g

from app.core.database import db
from app.core.course_access import course_member
from .discussion_models import Discussion, DiscussionReply
from .discussion_schemas import read_post, serialize_topic

topics = Blueprint("topics", __name__)


@topics.get("/courses/<int:course_id>/discussions")
@course_member
def list_topics(course_id):
    count = (
        db.select(db.func.count(DiscussionReply.id))
        .where(DiscussionReply.discussion_id == Discussion.id)
        .scalar_subquery()
    )
    query = (
        db.select(Discussion, count)
        .filter_by(course_id=course_id)
        .order_by(Discussion.created_at.desc(), Discussion.id.desc())
    )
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
