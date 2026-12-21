"""Admin REST API – Contract 2 (TV1 → TV4).

Endpoints:
    POST  /api/admin/courses          – Tạo khóa học & gán Teacher
    GET   /api/admin/users            – Danh sách người dùng
    PATCH /api/admin/users/<id>/role  – Nâng/hạ quyền user
    GET   /api/admin/logs             – Xem nhật ký hệ thống
"""

from flask import Blueprint, g, jsonify, request

from app.admin.services import create_course, get_audit_logs, get_users, update_user_role
from app.core.security import login_required, require_role

admin_bp = Blueprint("admin", __name__)


# ---- POST /api/admin/courses ------------------------------------------------

@admin_bp.route("/courses", methods=["POST"])
@login_required
@require_role("admin")
def admin_create_course():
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

    title = data.get("title")
    description = data.get("description", "")
    teacher_ids = data.get("teacher_ids", [])

    if not title:
        return (
            jsonify(
                {
                    "error": {
                        "code": "BAD_REQUEST",
                        "message": "Thiếu trường bắt buộc: title",
                        "details": {},
                    }
                }
            ),
            400,
        )

    course = create_course(title, description, teacher_ids, g.current_user)

    return (
        jsonify(
            {
                "course": {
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
            }
        ),
        201,
    )


# ---- GET /api/admin/users ---------------------------------------------------

@admin_bp.route("/users", methods=["GET"])
@login_required
@require_role("admin")
def admin_list_users():
    users = get_users()
    return jsonify({"users": users}), 200


# ---- PATCH /api/admin/users/<id>/role ----------------------------------------

@admin_bp.route("/users/<int:user_id>/role", methods=["PATCH"])
@login_required
@require_role("admin")
def admin_update_role(user_id):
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

    new_role = data.get("role")
    if not new_role:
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

    user, error = update_user_role(user_id, new_role, g.current_user)
    if error:
        return (
            jsonify({"error": {"code": "BAD_REQUEST", "message": error, "details": {}}}),
            400,
        )

    return jsonify({"user": user.to_dict()}), 200


# ---- GET /api/admin/logs ----------------------------------------------------

@admin_bp.route("/logs", methods=["GET"])
@login_required
@require_role("admin")
def admin_get_logs():
    logs = get_audit_logs()
    return jsonify({"logs": logs}), 200
