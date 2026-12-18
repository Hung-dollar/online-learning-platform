from functools import partial

from flask import Blueprint, g

from app.core.database import db
from app.core.course_access import course_member
from .discussion_models import Discussion, DiscussionReply
from .discussion_schemas import read_post, serialize_post, serialize_topic

replies = Blueprint("replies", __name__)
topic_member = partial(course_member, topic_model=Discussion)


@replies.get("/discussions/<int:discussion_id>")
@topic_member
def detail(course_id, topic):
    query = (
        db.select(DiscussionReply)
        .filter_by(discussion_id=topic.id)
        .order_by(DiscussionReply.created_at, DiscussionReply.id)
    )
    items = [serialize_post(post) for post in db.session.scalars(query)]
    return {"discussion": serialize_topic(topic, len(items)), "replies": items}


@replies.post("/discussions/<int:discussion_id>/replies")
@topic_member
def reply(course_id, topic):
    post = DiscussionReply(
        discussion_id=topic.id, author_id=g.current_user.id, **read_post("content")
    )
    db.session.add(post)
    db.session.commit()
    return serialize_post(post), 201
