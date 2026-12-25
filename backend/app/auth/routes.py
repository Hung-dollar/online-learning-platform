"""Auth REST API – Contract 2 (TV1 → TV4).

Endpoints:
    POST  /api/auth/register        – Đăng ký (không cần CSRF)
    POST  /api/auth/login           – Đăng nhập (không cần CSRF)
    POST  /api/auth/logout          – Đăng xuất (cần CSRF + session)
    GET   /api/auth/me              – Lấy thông tin user hiện tại
    PATCH /api/auth/me              – Cập nhật thông tin cá nhân (full_name)
    POST  /api/auth/change-password – Đổi mật khẩu (xoay session + CSRF)
"""

from flask import Blueprint, g, jsonify, request, session

from app.auth.services import (
    change_user_password,
    login_user,
    logout_user,
    register_user,
    update_user_profile,
)
from app.core.security import login_required

auth_bp = Blueprint("auth", __name__)


# ---- POST /api/auth/register ------------------------------------------------

@auth_bp.route("/register", methods=["POST"])
def register():
    data = request.get_json(silent=True)
    if not data:
        return (
            jsonify(
                {
                    "error": {
                        "code": "BAD_REQUEST",
                        "message": "Body JSON là bắt buộc",
                        "details": {},
                    }
                }
            ),
            400,
        )

    email = data.get("email")
    password = data.get("password")
    full_name = data.get("full_name")

    if not all([email, password, full_name]):
        return (
            jsonify(
                {
                    "error": {
                        "code": "BAD_REQUEST",
                        "message": "Thiếu trường bắt buộc: email, password, full_name",
                        "details": {},
                    }
                }
            ),
            400,
        )

    user, error = register_user(email, password, full_name)
    if error:
        return (
            jsonify({"error": {"code": "CONFLICT", "message": error, "details": {}}}),
            409,
        )

    return jsonify({"user": user.to_dict()}), 201


# ---- POST /api/auth/login ---------------------------------------------------

@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True)
    if not data:
        return (
            jsonify(
                {
                    "error": {
                        "code": "BAD_REQUEST",
                        "message": "Body JSON là bắt buộc",
                        "details": {},
                    }
                }
            ),
            400,
        )

    email = data.get("email")
    password = data.get("password")

    if not all([email, password]):
        return (
            jsonify(
                {
                    "error": {
                        "code": "BAD_REQUEST",
                        "message": "Thiếu trường bắt buộc: email, password",
                        "details": {},
                    }
                }
            ),
            400,
        )

    user, csrf_token, error = login_user(email, password)
    if error:
        return (
            jsonify(
                {"error": {"code": "UNAUTHORIZED", "message": error, "details": {}}}
            ),
            401,
        )

    return jsonify({"user": user.to_dict(), "csrf_token": csrf_token}), 200


# ---- POST /api/auth/logout --------------------------------------------------

@auth_bp.route("/logout", methods=["POST"])
@login_required
def logout():
    logout_user()
    return jsonify({"message": "Đăng xuất thành công"}), 200


# ---- GET /api/auth/me -------------------------------------------------------

@auth_bp.route("/me", methods=["GET"])
@login_required
def me():
    csrf_token = session.get("csrf_token")
    return jsonify({"user": g.current_user.to_dict(), "csrf_token": csrf_token}), 200


# ---- PATCH /api/auth/me -----------------------------------------------------

@auth_bp.route("/me", methods=["PATCH"])
@login_required
def update_me():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return (
            jsonify(
                {
                    "error": {
                        "code": "BAD_REQUEST",
                        "message": "Body JSON là bắt buộc",
                        "details": {},
                    }
                }
            ),
            400,
        )

    user, error = update_user_profile(g.current_user, data.get("full_name"))
    if error:
        return (
            jsonify(
                {"error": {"code": "BAD_REQUEST", "message": error, "details": {}}}
            ),
            400,
        )

    return jsonify({"user": user.to_dict()}), 200


# ---- POST /api/auth/change-password -----------------------------------------

@auth_bp.route("/change-password", methods=["POST"])
@login_required
def change_password():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return (
            jsonify(
                {
                    "error": {
                        "code": "BAD_REQUEST",
                        "message": "Body JSON là bắt buộc",
                        "details": {},
                    }
                }
            ),
            400,
        )

    current_password = data.get("current_password")
    new_password = data.get("new_password")
    if not current_password or not new_password:
        return (
            jsonify(
                {
                    "error": {
                        "code": "BAD_REQUEST",
                        "message": "Thiếu trường bắt buộc: current_password, new_password",
                        "details": {},
                    }
                }
            ),
            400,
        )

    csrf_token, error = change_user_password(
        g.current_user, current_password, new_password
    )
    if error:
        return (
            jsonify(
                {"error": {"code": "BAD_REQUEST", "message": error, "details": {}}}
            ),
            400,
        )

    return (
        jsonify({"message": "Đổi mật khẩu thành công", "csrf_token": csrf_token}),
        200,
    )
