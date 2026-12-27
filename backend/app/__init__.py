"""Flask application factory – TV1 (Tech Lead, Infra & Auth/Admin Backend).

Cấu hình:
  - SQLAlchemy + Alembic (D6, D7)
  - Session Cookie HttpOnly/SameSite/Secure (D5)
  - CORS cho React Frontend
  - CSRF middleware toàn cục (D5)
  - JSON error handlers chuẩn (D8)
  - Blueprints: auth, admin, courses, lectures, quizzes, discussions, video calls
"""

from datetime import timedelta
import hmac
import os

from flask import Blueprint, Flask, abort, jsonify, request, session
from flask_cors import CORS
from werkzeug.middleware.dispatcher import DispatcherMiddleware

from app.core.database import db, migrate


def create_app():
    app = Flask(__name__)

    # ---- Cấu hình cơ bản từ .env -------------------------------------------
    secret_key = (os.getenv("SECRET_KEY") or "").strip()
    if (os.getenv("FLASK_ENV") or "development").lower() == "production":
        placeholders = {
            "",
            "dev-secret-key",
            "thay-doi-chuoi-bi-mat-nay-khi-chay-that",
            "your_super_secret_flask_key_here",
        }
        if secret_key in placeholders or len(secret_key) < 24:
            raise RuntimeError(
                "SECRET_KEY phải được đặt bằng giá trị bí mật mạnh (>= 24 ký tự) khi chạy production"
            )
    app.config["SECRET_KEY"] = secret_key or "dev-secret-key"
    app.config["SQLALCHEMY_DATABASE_URI"] = os.getenv("DATABASE_URL")
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
    app.config["MAX_CONTENT_LENGTH"] = 25 * 1024 * 1024
    app.config["PERMANENT_SESSION_LIFETIME"] = timedelta(hours=12)
    app.config["MIN_LECTURE_STUDY_SECONDS"] = int(
        os.getenv("MIN_LECTURE_STUDY_SECONDS", "300")
    )
    app.config["LOGIN_RATE_LIMIT_MAX"] = int(
        os.getenv("LOGIN_RATE_LIMIT_MAX", "10")
    )
    app.config["LOGIN_RATE_LIMIT_WINDOW"] = int(
        os.getenv("LOGIN_RATE_LIMIT_WINDOW", "60")
    )
    app.config["UPLOAD_DIR"] = os.getenv(
        "UPLOAD_DIR",
        os.path.join(
            os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
            "uploads",
        ),
    )

    # ---- Session Cookie bảo mật (D5) ----------------------------------------
    app.config["SESSION_COOKIE_HTTPONLY"] = True
    app.config["SESSION_COOKIE_SAMESITE"] = os.getenv(
        "SESSION_COOKIE_SAMESITE", "Lax"
    )
    app.config["SESSION_COOKIE_SECURE"] = (
        os.getenv("SESSION_COOKIE_SECURE", "false").lower() == "true"
    )

    # ---- CORS cho React Frontend --------------------------------------------
    CORS(
        app,
        origins=[os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")],
        supports_credentials=True,
    )

    # ---- Khởi tạo DB & Migration --------------------------------------------
    db.init_app(app)
    migrate.init_app(app, db)

    # ---- Import tất cả models để Alembic autogenerate nhận diện (Contract 5) -
    with app.app_context():
        from app.admin.models import AuditLog  # noqa: F401
        from app.auth.models import User  # noqa: F401
        from app.courses.models import Course  # noqa: F401
        from app.courses.models import CourseTeacher  # noqa: F401
        from app.courses.models import Enrollment  # noqa: F401
        from app.courses.models import EnrollmentRequest  # noqa: F401
        from app.lectures.models import CourseMaterial, Lecture, LectureCompletion, LectureStudy  # noqa: F401
        from app.quizzes.models import Quiz, QuizAttempt, QuizQuestion  # noqa: F401
        from app.discussions.discussion_models import Discussion, DiscussionReply  # noqa: F401
        from app.video_calls.video_session import VideoSession  # noqa: F401

    # ---- JSON error handlers chuẩn (D8) -------------------------------------
    from app.core.errors import register_error_handlers

    register_error_handlers(app)

    # ---- Middleware CSRF (D5) ------------------------------------------------
    # POST/PUT/PATCH/DELETE bắt buộc X-CSRF-Token, trừ register & login.
    CSRF_EXEMPT = frozenset({"/api/auth/register", "/api/auth/login"})

    @app.before_request
    def csrf_protect():
        if request.method in ("POST", "PUT", "PATCH", "DELETE"):
            if request.path not in CSRF_EXEMPT:
                # Trả 401 trước 403 CSRF khi hết hạn phiên để FE tự redirect /login
                if not session.get("user_id"):
                    return (
                        jsonify(
                            {
                                "error": {
                                    "code": "UNAUTHORIZED",
                                    "message": "Chưa đăng nhập",
                                    "details": {},
                                }
                            }
                        ),
                        401,
                    )
                token = request.headers.get("X-CSRF-Token", "")
                session_token = session.get("csrf_token", "")
                if not token or not session_token or not hmac.compare_digest(
                    token, session_token
                ):
                    return (
                        jsonify(
                            {
                                "error": {
                                    "code": "CSRF_ERROR",
                                    "message": "CSRF token không hợp lệ hoặc thiếu",
                                    "details": {},
                                }
                            }
                        ),
                        403,
                    )

    # ---- Healthcheck ---------------------------------------------------------
    @app.get("/api/health")
    def health_check():
        return jsonify({"status": "ok"}), 200

    # ---- Register Blueprints -------------------------------------------------
    from app.admin.routes import admin_bp
    from app.auth.routes import auth_bp
    from app.courses.routes import courses_bp, users_bp
    from app.lectures.routes import lectures_bp
    from app.quizzes.routes import quizzes_bp
    from app.uploads.routes import uploads_bp
    from app.discussions.reply_routes import replies
    from app.discussions.topic_routes import topics
    from app.video_calls.livekit_webhook import create_webhook
    from app.video_calls.token_routes import video

    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    app.register_blueprint(admin_bp, url_prefix="/api/admin")
    app.register_blueprint(courses_bp, url_prefix="/api/courses")
    app.register_blueprint(users_bp, url_prefix="/api/users")
    app.register_blueprint(lectures_bp, url_prefix="/api")
    app.register_blueprint(quizzes_bp, url_prefix="/api")
    app.register_blueprint(uploads_bp, url_prefix="/api/uploads")

    tv3 = Blueprint("tv3", __name__, url_prefix="/api")

    @tv3.url_value_preprocessor
    def require_session(endpoint, values):
        # Trả 401 trước khi kiểm tra CSRF, cho phép CORS preflight.
        if request.method == "OPTIONS":
            return
        user_id = session.get("user_id")
        if not user_id:
            abort(401)
        from app.auth.models import User

        user = db.session.get(User, user_id)
        if not user or session.get("session_version", 1) != (user.session_version or 1):
            session.clear()
            abort(401)
        if user.is_banned:
            session.clear()
            abort(403, description="Tài khoản của bạn đã bị khóa bởi quản trị viên")

    for module in (topics, replies, video):
        tv3.register_blueprint(module)
    app.register_blueprint(tv3)

    # Webhook xác thực bằng chữ ký LiveKit, độc lập với cookie và CSRF.
    app.wsgi_app = DispatcherMiddleware(
        app.wsgi_app, {"/api/livekit/webhook": create_webhook(app)}
    )

    return app
