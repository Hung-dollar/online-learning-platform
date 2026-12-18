"""Run with flask --app run_discussions_video run from backend/."""

from flask import Blueprint, abort, request, session
from werkzeug.middleware.dispatcher import DispatcherMiddleware

from app import create_app as create_base
from app.discussions.reply_routes import replies
from app.discussions.topic_routes import topics
from app.video_calls.token_routes import video
from app.video_calls.livekit_webhook import create_webhook


def create_app():
    app = create_base()
    tv3 = Blueprint("tv3", __name__, url_prefix="/api")

    @tv3.url_value_preprocessor
    def require_session(endpoint, values):
        # Reject anonymous POSTs before the global CSRF check. OPTIONS is for CORS.
        if request.method != "OPTIONS" and not session.get("user_id"):
            abort(401)

    for module in (topics, replies, video):
        tv3.register_blueprint(module)
    app.register_blueprint(tv3)
    app.wsgi_app = DispatcherMiddleware(
        app.wsgi_app, {"/api/livekit/webhook": create_webhook(app)}
    )
    return app
