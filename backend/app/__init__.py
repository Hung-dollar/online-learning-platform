"""Flask application factory – TV1 (Tech Lead, Infra & Auth/Admin Backend).

Cấu hình:
  - SQLAlchemy + Alembic (D6, D7)
  - Session Cookie HttpOnly/SameSite/Secure (D5)
  - CORS cho React Frontend
  - CSRF middleware toàn cục (D5)
  - JSON error handlers chuẩn (D8)
  - Blueprints: auth, admin, courses, lectures, quizzes
"""

import hmac
import os

from flask import Flask, jsonify, request, session
from flask_cors import CORS

from app.core.database import db, migrate


def create_app():
    app = Flask(__name__)

    # ---- Cấu hình cơ bản từ .env -------------------------------------------
    app.config["SECRET_KEY"] = os.getenv("SECRET_KEY", "dev-secret-key")
    app.config["SQLALCHEMY_DATABASE_URI"] = os.getenv("DATABASE_URL")
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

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
        from app.lectures.models import Lecture  # noqa: F401
        from app.quizzes.models import Quiz, QuizAttempt, QuizQuestion  # noqa: F401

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
    from app.courses.routes import courses_bp
    from app.lectures.routes import lectures_bp
    from app.quizzes.routes import quizzes_bp

    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    app.register_blueprint(admin_bp, url_prefix="/api/admin")
    app.register_blueprint(courses_bp, url_prefix="/api/courses")
    app.register_blueprint(lectures_bp, url_prefix="/api")
    app.register_blueprint(quizzes_bp, url_prefix="/api")

    return app
