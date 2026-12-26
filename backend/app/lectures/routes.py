"""Lectures REST API – Contract 3 (TV2 → TV4, TV5).

Endpoints:
    GET    /api/courses/<id>/lectures – Danh sách bài giảng của khóa học
    POST   /api/courses/<id>/lectures – Tạo bài giảng mới (Teacher phụ trách / Admin)
    PUT    /api/lectures/<id>         – Cập nhật bài giảng
    DELETE /api/lectures/<id>         – Xóa bài giảng
    POST   /api/lectures/<id>/complete – Đánh dấu đã hoàn thành bài giảng (Learner)
    DELETE /api/lectures/<id>/complete – Bỏ đánh dấu hoàn thành bài giảng (Learner)
"""

from flask import Blueprint, g, jsonify, request

from app.core.security import login_required, require_course_scope, require_role
from app.courses.services import error_response
from app.lectures.services import (
    create_course_material,
    create_lecture,
    delete_course_material,
    delete_lecture,
    list_course_lectures,
    list_course_materials,
    record_lecture_heartbeat,
    reorder_course_chapters,
    set_lecture_completion,
    update_lecture,
)

lectures_bp = Blueprint("lectures", __name__)


@lectures_bp.route("/courses/<int:course_id>/lectures", methods=["GET"])
@login_required
def get_lectures(course_id):
    lectures, err_code, err_msg, status = list_course_lectures(
        course_id, g.current_user
    )
    if err_code:
        return error_response(err_code, err_msg, status)
    return jsonify({"lectures": lectures}), 200


@lectures_bp.route("/courses/<int:course_id>/lectures", methods=["POST"])
@login_required
@require_role("teacher", "admin")
@require_course_scope(param="course_id")
def add_lecture(course_id):
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not data:
        return error_response("BAD_REQUEST", "Body JSON là bắt buộc", 400)

    lecture, err_code, err_msg, status = create_lecture(course_id, data)
    if err_code:
        return error_response(err_code, err_msg, status)
    return jsonify({"lecture": lecture}), status


@lectures_bp.route("/courses/<int:course_id>/chapters/reorder", methods=["PUT"])
@login_required
@require_role("teacher", "admin")
@require_course_scope(param="course_id")
def reorder_chapters(course_id):
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not data:
        return error_response("BAD_REQUEST", "Body JSON là bắt buộc", 400)

    lectures, err_code, err_msg, status = reorder_course_chapters(course_id, data)
    if err_code:
        return error_response(err_code, err_msg, status)
    return jsonify({"lectures": lectures}), status


@lectures_bp.route("/lectures/<int:lecture_id>", methods=["PUT"])
@login_required
@require_role("teacher", "admin")
def edit_lecture(lecture_id):
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not data:
        return error_response("BAD_REQUEST", "Body JSON là bắt buộc", 400)

    lecture, err_code, err_msg, status = update_lecture(
        lecture_id, data, g.current_user
    )
    if err_code:
        return error_response(err_code, err_msg, status)
    return jsonify({"lecture": lecture}), status


@lectures_bp.route("/lectures/<int:lecture_id>", methods=["DELETE"])
@login_required
@require_role("teacher", "admin")
def remove_lecture(lecture_id):
    payload, err_code, err_msg, status = delete_lecture(
        lecture_id, g.current_user
    )
    if err_code:
        return error_response(err_code, err_msg, status)
    return jsonify(payload), status


@lectures_bp.route("/lectures/<int:lecture_id>/heartbeat", methods=["POST"])
@login_required
@require_role("learner")
def lecture_heartbeat(lecture_id):
    data = request.get_json(silent=True)
    if data is None:
        elapsed_delta = 0
    elif isinstance(data, dict):
        elapsed_delta = data.get("elapsed_delta", 0)
    else:
        return error_response("BAD_REQUEST", "Body JSON phải là object", 400)

    payload, err_code, err_msg, status = record_lecture_heartbeat(
        lecture_id, g.current_user, elapsed_delta
    )
    if err_code:
        return error_response(err_code, err_msg, status)
    return jsonify(payload), status


@lectures_bp.route("/lectures/<int:lecture_id>/complete", methods=["POST"])
@login_required
@require_role("learner")
def mark_lecture_complete(lecture_id):
    payload, err_code, err_msg, status = set_lecture_completion(
        lecture_id, g.current_user, True
    )
    if err_code:
        return error_response(err_code, err_msg, status)
    return jsonify(payload), status


@lectures_bp.route("/lectures/<int:lecture_id>/complete", methods=["DELETE"])
@login_required
@require_role("learner")
def unmark_lecture_complete(lecture_id):
    payload, err_code, err_msg, status = set_lecture_completion(
        lecture_id, g.current_user, False
    )
    if err_code:
        return error_response(err_code, err_msg, status)
    return jsonify(payload), status


@lectures_bp.route("/courses/<int:course_id>/materials", methods=["GET"])
@login_required
def get_materials(course_id):
    materials, err_code, err_msg, status = list_course_materials(
        course_id, g.current_user
    )
    if err_code:
        return error_response(err_code, err_msg, status)
    return jsonify({"materials": materials}), 200


@lectures_bp.route("/courses/<int:course_id>/materials", methods=["POST"])
@login_required
@require_role("teacher", "admin")
@require_course_scope(param="course_id")
def add_material(course_id):
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not data:
        return error_response("BAD_REQUEST", "Body JSON là bắt buộc", 400)

    material, err_code, err_msg, status = create_course_material(
        course_id, data, g.current_user
    )
    if err_code:
        return error_response(err_code, err_msg, status)
    return jsonify({"material": material}), status


@lectures_bp.route("/materials/<int:material_id>", methods=["DELETE"])
@login_required
@require_role("teacher", "admin")
def remove_material(material_id):
    payload, err_code, err_msg, status = delete_course_material(
        material_id, g.current_user
    )
    if err_code:
        return error_response(err_code, err_msg, status)
    return jsonify(payload), status
