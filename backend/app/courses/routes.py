"""Courses REST API – Contract 3 (TV2 → TV4, TV5).

Endpoints:
    GET  /api/courses            – Danh sách khóa học theo vai trò
    GET  /api/courses/<id>       – Chi tiết khóa học, bài giảng, bài kiểm tra, học viên
    POST /api/courses/<id>/enroll – Learner tự đăng ký khóa học
"""

from flask import Blueprint, g, jsonify

from app.core.security import login_required, require_role
from app.courses.services import (
    enroll_learner_in_course,
    error_response,
    get_course_detail,
    list_courses_for_user,
)

courses_bp = Blueprint("courses", __name__)


@courses_bp.route("", methods=["GET"])
@login_required
def get_courses():
    courses = list_courses_for_user(g.current_user)
    return jsonify({"courses": courses}), 200


@courses_bp.route("/<int:course_id>", methods=["GET"])
@login_required
def get_course(course_id):
    payload, err_code, err_msg, status = get_course_detail(
        course_id, g.current_user
    )
    if err_code:
        return error_response(err_code, err_msg, status)
    return jsonify(payload), 200


@courses_bp.route("/<int:course_id>/enroll", methods=["POST"])
@login_required
@require_role("learner")
def enroll_course(course_id):
    payload, err_code, err_msg, status = enroll_learner_in_course(
        course_id, g.current_user
    )
    if err_code:
        return error_response(err_code, err_msg, status)
    return jsonify(payload), status
