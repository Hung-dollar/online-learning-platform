"""Quizzes REST API – Contract 3 (TV2 → TV4, TV5).

Endpoints:
    POST /api/courses/<id>/quizzes  – Tạo bài kiểm tra (Teacher phụ trách / Admin)
    GET  /api/quizzes/<id>          – Lấy đề thi (ẩn correct_index với Learner)
    POST /api/quizzes/<id>/attempts – Nộp bài & chấm điểm tự động (Learner)
    GET  /api/quizzes/<id>/results  – Xem lịch sử/kết quả làm bài
"""

from flask import Blueprint, g, jsonify, request

from app.core.security import login_required, require_course_scope, require_role
from app.courses.services import error_response
from app.quizzes.services import (
    create_quiz,
    get_quiz_for_user,
    get_quiz_results,
    submit_quiz_attempt,
)

quizzes_bp = Blueprint("quizzes", __name__)


@quizzes_bp.route("/courses/<int:course_id>/quizzes", methods=["POST"])
@login_required
@require_role("teacher", "admin")
@require_course_scope(param="course_id")
def add_quiz(course_id):
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not data:
        return error_response("BAD_REQUEST", "Body JSON là bắt buộc", 400)

    quiz, err_code, err_msg, status = create_quiz(course_id, data)
    if err_code:
        return error_response(err_code, err_msg, status)
    return jsonify({"quiz": quiz}), status


@quizzes_bp.route("/quizzes/<int:quiz_id>", methods=["GET"])
@login_required
def get_quiz(quiz_id):
    quiz, err_code, err_msg, status = get_quiz_for_user(
        quiz_id, g.current_user
    )
    if err_code:
        return error_response(err_code, err_msg, status)
    return jsonify({"quiz": quiz}), 200


@quizzes_bp.route("/quizzes/<int:quiz_id>/attempts", methods=["POST"])
@login_required
@require_role("learner")
def attempt_quiz(quiz_id):
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error_response("BAD_REQUEST", "Body JSON là bắt buộc", 400)

    result, err_code, err_msg, status = submit_quiz_attempt(
        quiz_id, data, g.current_user
    )
    if err_code:
        return error_response(err_code, err_msg, status)
    return jsonify(result), status


@quizzes_bp.route("/quizzes/<int:quiz_id>/results", methods=["GET"])
@login_required
def quiz_results(quiz_id):
    results, err_code, err_msg, status = get_quiz_results(
        quiz_id, g.current_user
    )
    if err_code:
        return error_response(err_code, err_msg, status)
    return jsonify({"results": results}), 200
