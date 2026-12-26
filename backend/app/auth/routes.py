"""Auth REST API – Contract 2 (TV1 → TV4).

Endpoints:
    POST  /api/auth/register        – Đăng ký (không cần CSRF)
    POST  /api/auth/login           – Đăng nhập (không cần CSRF)
    POST  /api/auth/logout          – Đăng xuất (cần CSRF + session)
    GET   /api/auth/me              – Lấy thông tin user hiện tại
    PATCH /api/auth/me              – Cập nhật thông tin cá nhân (full_name)
    POST  /api/auth/change-password – Đổi mật khẩu (xoay session + CSRF + thu hồi phiên cũ)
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


def _client_ip() -> str:
    return request.remote_addr or "unknown"


# ---- POST /api/auth/register ------------------------------------------------

@auth_bp.route("/register", methods=["POST"])
def register():
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not data:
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

    if (
        not isinstance(email, str)
        or not isinstance(password, str)
        or not isinstance(full_name, str)
        or not email.strip()
        or not password
        or not full_name.strip()
    ):
        return (
            jsonify(
                {
                    "error": {
                        "code": "BAD_REQUEST",
                        "message": "Thiếu hoặc sai định dạng trường bắt buộc: email, password, full_name",
                        "details": {},
                    }
                }
            ),
            400,
        )

    user, err_code, err_msg = register_user(email, password, full_name)
    if err_code:
        status = 409 if err_code == "CONFLICT" else 400
        return (
            jsonify({"error": {"code": err_code, "message": err_msg, "details": {}}}),
            status,
        )

    return jsonify({"user": user.to_dict()}), 201


# ---- POST /api/auth/login ---------------------------------------------------

@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not data:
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

    if (
        not isinstance(email, str)
        or not isinstance(password, str)
        or not email.strip()
        or not password
    ):
        return (
            jsonify(
                {
                    "error": {
                        "code": "BAD_REQUEST",
                        "message": "Thiếu hoặc sai định dạng trường bắt buộc: email, password",
                        "details": {},
                    }
                }
            ),
            400,
        )

    user, csrf_token, err_code, err_msg = login_user(
        email, password, client_ip=_client_ip()
    )
    if err_code:
        status = (
            429
            if err_code == "RATE_LIMITED"
            else 403
            if err_code == "ACCOUNT_BANNED"
            else 400
            if err_code == "BAD_REQUEST"
            else 401
        )
        return (
            jsonify({"error": {"code": err_code, "message": err_msg, "details": {}}}),
            status,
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
    if (
        not isinstance(current_password, str)
        or not isinstance(new_password, str)
        or not current_password
        or not new_password
    ):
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
