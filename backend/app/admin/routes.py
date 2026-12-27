"""Admin REST API – Contract 2 (TV1 → TV4).

Endpoints:
    POST   /api/admin/courses          – Tạo khóa học & gán Teacher
    PUT    /api/admin/courses/<id>     – Cập nhật khóa học & danh sách Teacher
    DELETE /api/admin/courses/<id>     – Xóa khóa học
    GET    /api/admin/users            – Danh sách người dùng (hỗ trợ ?q=&page=&limit=)
    PATCH  /api/admin/users/<id>/role  – Nâng/hạ quyền user
    GET    /api/admin/logs             – Xem nhật ký hệ thống (hỗ trợ ?q=&page=&limit=)
"""

from flask import Blueprint, g, jsonify, request

from app.admin.services import (
    create_course,
    create_user,
    delete_course,
    delete_user,
    get_admin_overview,
    get_audit_logs,
    get_users,
    set_user_ban_status,
    update_course,
    update_user_role,
)
from app.core.security import login_required, require_role

admin_bp = Blueprint("admin", __name__)


def _parse_optional_int(value: str | None) -> int | None:
    if value is None or value == "":
        return None
    s = value.strip()
    if s.isascii() and s.isdigit():
        return int(s)
    return None


def _serialize_admin_course(course) -> dict:
    return {
        "id": course.id,
        "title": course.title,
        "description": course.description,
        "created_by": course.created_by,
        "created_at": course.created_at.isoformat(),
        "teachers": [
            {"id": ct.user_id, "full_name": ct.teacher.full_name}
            for ct in course.teachers
        ],
    }


# ---- GET /api/admin/overview ------------------------------------------------

@admin_bp.route("/overview", methods=["GET"])
@login_required
@require_role("admin")
def admin_overview():
    return jsonify(get_admin_overview()), 200


# ---- POST /api/admin/courses ------------------------------------------------

@admin_bp.route("/courses", methods=["POST"])
@login_required
@require_role("admin")
def admin_create_course():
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

    title = data.get("title")
    description = data.get("description", "")
    teacher_ids = data.get("teacher_ids", [])

    course, error = create_course(title, description, teacher_ids, g.current_user)
    if error:
        return (
            jsonify(
                {"error": {"code": "BAD_REQUEST", "message": error, "details": {}}}
            ),
            400,
        )

    return jsonify({"course": _serialize_admin_course(course)}), 201


# ---- PUT /api/admin/courses/<id> --------------------------------------------

@admin_bp.route("/courses/<int:course_id>", methods=["PUT"])
@login_required
@require_role("admin")
def admin_update_course(course_id):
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

    course, error, status = update_course(
        course_id,
        data.get("title") if "title" in data else None,
        data.get("description") if "description" in data else None,
        data.get("teacher_ids") if "teacher_ids" in data else None,
        g.current_user,
    )
    if error:
        code = "NOT_FOUND" if status == 404 else "BAD_REQUEST"
        return (
            jsonify({"error": {"code": code, "message": error, "details": {}}}),
            status,
        )

    return jsonify({"course": _serialize_admin_course(course)}), 200


# ---- DELETE /api/admin/courses/<id> -----------------------------------------

@admin_bp.route("/courses/<int:course_id>", methods=["DELETE"])
@login_required
@require_role("admin")
def admin_delete_course(course_id):
    ok, error, status = delete_course(course_id, g.current_user)
    if not ok:
        return (
            jsonify({"error": {"code": "NOT_FOUND", "message": error, "details": {}}}),
            status,
        )
    return jsonify({"message": "Đã xóa khóa học"}), 200


# ---- GET /api/admin/users ---------------------------------------------------

@admin_bp.route("/users", methods=["GET"])
@login_required
@require_role("admin")
def admin_list_users():
    q = request.args.get("q")
    page = _parse_optional_int(request.args.get("page"))
    limit = _parse_optional_int(request.args.get("limit"))
    users, pagination = get_users(q=q, page=page, limit=limit)
    payload = {"users": users}
    if pagination is not None:
        payload["pagination"] = pagination
    return jsonify(payload), 200


# ---- POST /api/admin/users --------------------------------------------------

@admin_bp.route("/users", methods=["POST"])
@login_required
@require_role("admin")
def admin_create_user():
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

    user, err_code, err_msg, status = create_user(
        data.get("email"),
        data.get("password"),
        data.get("full_name"),
        data.get("role", "learner"),
        g.current_user,
    )
    if err_code:
        return (
            jsonify({"error": {"code": err_code, "message": err_msg, "details": {}}}),
            status,
        )

    return jsonify({"user": user.to_dict()}), status


# ---- PATCH /api/admin/users/<id>/status -------------------------------------

@admin_bp.route("/users/<int:user_id>/status", methods=["PATCH"])
@login_required
@require_role("admin")
def admin_update_user_status(user_id):
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or "is_banned" not in data:
        return (
            jsonify(
                {
                    "error": {
                        "code": "BAD_REQUEST",
                        "message": "Thiếu trường bắt buộc: is_banned",
                        "details": {},
                    }
                }
            ),
            400,
        )

    user, err_code, err_msg, status = set_user_ban_status(
        user_id, data.get("is_banned"), g.current_user
    )
    if err_code:
        return (
            jsonify({"error": {"code": err_code, "message": err_msg, "details": {}}}),
            status,
        )

    return jsonify({"user": user.to_dict()}), 200


# ---- DELETE /api/admin/users/<id> -------------------------------------------

@admin_bp.route("/users/<int:user_id>", methods=["DELETE"])
@login_required
@require_role("admin")
def admin_delete_user(user_id):
    ok, err_code, err_msg, status = delete_user(user_id, g.current_user)
    if not ok:
        return (
            jsonify({"error": {"code": err_code, "message": err_msg, "details": {}}}),
            status,
        )
    return jsonify({"message": "Đã xóa vĩnh viễn tài khoản"}), 200


# ---- PATCH /api/admin/users/<id>/role ----------------------------------------

@admin_bp.route("/users/<int:user_id>/role", methods=["PATCH"])
@login_required
@require_role("admin")
def admin_update_role(user_id):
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

    new_role = data.get("role")
    if not isinstance(new_role, str) or not new_role.strip():
        return (
            jsonify(
                {
                    "error": {
                        "code": "BAD_REQUEST",
                        "message": "Thiếu trường bắt buộc: role",
                        "details": {},
                    }
                }
            ),
            400,
        )

    user, err_code, err_msg, status = update_user_role(
        user_id, new_role.strip(), g.current_user
    )
    if err_code:
        return (
            jsonify({"error": {"code": err_code, "message": err_msg, "details": {}}}),
            status,
        )

    return jsonify({"user": user.to_dict()}), 200


# ---- GET /api/admin/logs ----------------------------------------------------

@admin_bp.route("/logs", methods=["GET"])
@login_required
@require_role("admin")
def admin_get_logs():
    q = request.args.get("q")
    page = _parse_optional_int(request.args.get("page"))
    limit = _parse_optional_int(request.args.get("limit"))
    logs, pagination = get_audit_logs(q=q, page=page, limit=limit)
    payload = {"logs": logs}
    if pagination is not None:
        payload["pagination"] = pagination
    return jsonify(payload), 200
