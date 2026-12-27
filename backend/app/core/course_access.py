"""Shared TV3 access checks using TV1 auth and Contract 5 enrollment keys."""

from functools import wraps

from flask import abort, g

from app.core.database import db
from app.core.security import login_required, require_course_scope, require_role


def course_member(view, *, topic_model=None):
    @require_course_scope()
    @wraps(view)
    def checked(*, course_id, **kwargs):
        if g.current_user.role == "learner":
            enrollments = db.metadata.tables["enrollments"]
            membership = db.select(enrollments.c.user_id).filter_by(
                course_id=course_id, user_id=g.current_user.id
            )
            if db.session.scalar(membership) is None:
                abort(403)
        return view(course_id=course_id, **kwargs)

    @login_required
    @require_role("admin", "teacher", "learner")
    @wraps(view)
    def resolve(**kwargs):
        if topic_model is not None:
            topic = db.get_or_404(topic_model, kwargs.pop("discussion_id"))
            kwargs.update(topic=topic, course_id=topic.course_id)
        return checked(**kwargs)

    return resolve
