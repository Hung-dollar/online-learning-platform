from functools import partial

from flask import Blueprint, abort, g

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


@replies.delete("/discussions/<int:discussion_id>/replies/<int:reply_id>")
@topic_member
def delete_reply(course_id, topic, reply_id):
    post = DiscussionReply.query.filter_by(
        id=reply_id, discussion_id=topic.id
    ).first()
    if not post:
        abort(404, description="Không tìm thấy bình luận.")
    if post.author_id != g.current_user.id and g.current_user.role not in ("teacher", "admin"):
        abort(403, description="Bạn không có quyền xóa bình luận này.")
    db.session.delete(post)
    db.session.commit()
    return {"message": "Đã xóa bình luận"}, 200
