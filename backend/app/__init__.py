import os
from flask import Flask, jsonify
from flask_cors import CORS
from app.core.database import db, migrate


def create_app():
    app = Flask(__name__)

    # Cấu hình cơ bản từ biến môi trường (.env)
    app.config["SECRET_KEY"] = os.getenv("SECRET_KEY", "dev-secret-key")
    app.config["SQLALCHEMY_DATABASE_URI"] = os.getenv("DATABASE_URL")
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

    # Cấu hình Session Cookie bảo mật theo D5
    app.config["SESSION_COOKIE_HTTPONLY"] = True
    app.config["SESSION_COOKIE_SAMESITE"] = os.getenv("SESSION_COOKIE_SAMESITE", "Lax")
    app.config["SESSION_COOKIE_SECURE"] = (
        os.getenv("SESSION_COOKIE_SECURE", "false").lower() == "true"
    )

    # Cho phép React Frontend gửi kèm cookie session
    CORS(
        app,
        origins=[os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")],
        supports_credentials=True,
    )

    # Gắn DB & Migration vào app
    db.init_app(app)
    migrate.init_app(app, db)

    # Route kiểm tra sống (Healthcheck)
    @app.get("/api/health")
    def health_check():
        return jsonify({"status": "ok"}), 200

    # Sau này TV1, TV2, TV3 sẽ đăng ký Blueprint các module ở đây:
    # from app.auth.routes import auth_bp
    # app.register_blueprint(auth_bp, url_prefix="/api/auth")

    return app