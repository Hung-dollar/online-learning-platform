"""Courses business logic & shared TV2 scope helpers – Contract 1 & 3."""

from collections import defaultdict
from datetime import datetime, timezone

from flask import jsonify
from sqlalchemy import case, func
from sqlalchemy.exc import IntegrityError

from app.auth.models import User
from app.core.database import db
from app.courses.models import Course, CourseTeacher, Enrollment, EnrollmentRequest
from app.lectures.models import Lecture
from app.quizzes.models import Quiz, QuizAttempt, QuizQuestion


def error_response(
    code: str,
    message: str,
    status_code: int,
    details: dict | None = None,
):
    """Chuẩn hóa JSON response lỗi theo quyết định kiến trúc D8."""
    return (
        jsonify(
            {
                "error": {
                    "code": code,
                    "message": message,
                    "details": details or {},
                }
            }
        ),
        status_code,
    )


def format_iso_utc(dt: datetime | None) -> str | None:
    """Chuẩn hóa datetime về chuỗi ISO-8601 UTC."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat()


def is_course_teacher(user, course_id: int) -> bool:
    """Kiểm tra user có phải Teacher được phân công phụ trách khóa học không."""
    if not user or user.role != "teacher":
        return False
    return (
        CourseTeacher.query.filter_by(
            course_id=course_id, user_id=user.id
        ).first()
        is not None
    )


def is_enrolled_learner(user, course_id: int) -> bool:
    """Kiểm tra user có phải Learner đã đăng ký khóa học không."""
    if not user or user.role != "learner":
        return False
    return (
        Enrollment.query.filter_by(course_id=course_id, user_id=user.id).first()
        is not None
    )


def can_manage_course(user, course_id: int) -> bool:
    """Admin hoặc Teacher được phân công khóa học mới có quyền quản lý."""
    if not user:
        return False
    return user.role == "admin" or is_course_teacher(user, course_id)


def can_access_course_content(user, course_id: int) -> bool:
    """Người được xem nội dung khóa học: Admin, Teacher phụ trách, hoặc Learner đã enroll."""
    return can_manage_course(user, course_id) or is_enrolled_learner(
        user, course_id
    )


def _fetch_course_teachers_map(course_ids: list[int]) -> dict[int, list[dict]]:
    """Tải danh sách giảng viên theo lô để tránh N+1 query."""
    teachers_map: dict[int, list[dict]] = defaultdict(list)
    if not course_ids:
        return teachers_map

    rows = (
        db.session.query(CourseTeacher.course_id, User.id, User.full_name)
        .join(User, User.id == CourseTeacher.user_id)
        .filter(CourseTeacher.course_id.in_(course_ids))
        .order_by(User.id.asc())
        .all()
    )
    for cid, uid, full_name in rows:
        teachers_map[cid].append({"id": uid, "full_name": full_name})
    return teachers_map


def list_courses_for_user(user) -> list[dict]:
    """Liệt kê khóa học theo vai trò: Teacher chỉ thấy khóa được phân công."""
    if user.role == "teacher":
        courses = (
            Course.query.join(
                CourseTeacher, CourseTeacher.course_id == Course.id
            )
            .filter(CourseTeacher.user_id == user.id)
            .order_by(Course.id.asc())
            .all()
        )
    else:
        courses = Course.query.order_by(Course.id.asc()).all()

    if not courses:
        return []

    course_ids = [c.id for c in courses]
    teachers_map = _fetch_course_teachers_map(course_ids)

    pending_ids = set()
    enrolled_ids: set[int] = set()
    if user.role == "learner":
        pending_ids = {
            row.course_id for row in EnrollmentRequest.query.filter_by(user_id=user.id)
        }
        enrolled_rows = (
            db.session.query(Enrollment.course_id)
            .filter(
                Enrollment.user_id == user.id,
                Enrollment.course_id.in_(course_ids),
            )
            .all()
        )
        enrolled_ids = {row[0] for row in enrolled_rows}

    lecture_counts = dict(
        db.session.query(Lecture.course_id, func.count(Lecture.id))
        .filter(Lecture.course_id.in_(course_ids))
        .group_by(Lecture.course_id)
        .all()
    )
    quiz_counts = dict(
        db.session.query(Quiz.course_id, func.count(Quiz.id))
        .filter(Quiz.course_id.in_(course_ids))
        .group_by(Quiz.course_id)
        .all()
    )

    return [
        {
            "id": course.id,
            "title": course.title,
            "description": course.description or "",
            "created_by": course.created_by,
            "created_at": format_iso_utc(course.created_at),
            "teachers": teachers_map.get(course.id, []),
            "is_enrolled": course.id in enrolled_ids,
            "is_pending": course.id in pending_ids,
            "lecture_count": lecture_counts.get(course.id, 0),
            "quiz_count": quiz_counts.get(course.id, 0),
        }
        for course in courses
    ]


def _build_course_students(course_id: int, total_quizzes: int) -> list[dict]:
    """Tổng hợp danh sách học viên ghi danh và tiến độ quiz (cho Teacher/Admin)."""
    enrollment_rows = (
        db.session.query(Enrollment, User)
        .join(User, User.id == Enrollment.user_id)
        .filter(Enrollment.course_id == course_id)
        .order_by(Enrollment.enrolled_at.desc(), User.id.asc())
        .all()
    )
    if not enrollment_rows:
        return []

    stats_by_user: dict[int, tuple[int, float | None]] = {}
    if total_quizzes > 0:
        avg_expr = func.avg(
            case(
                (
                    QuizAttempt.max_score > 0,
                    (QuizAttempt.score * 100.0) / QuizAttempt.max_score,
                ),
                else_=None,
            )
        )
        stat_rows = (
            db.session.query(
                QuizAttempt.user_id,
                func.count(func.distinct(QuizAttempt.quiz_id)),
                avg_expr,
            )
            .join(Quiz, Quiz.id == QuizAttempt.quiz_id)
            .filter(Quiz.course_id == course_id)
            .group_by(QuizAttempt.user_id)
            .all()
        )
        stats_by_user = {
            uid: (completed_count, avg_pct)
            for uid, completed_count, avg_pct in stat_rows
        }

    students = []
    for enrollment, student in enrollment_rows:
        completed_count, avg_pct = stats_by_user.get(student.id, (0, None))
        avg_score = round(float(avg_pct), 1) if avg_pct is not None else None
        students.append(
            {
                "id": student.id,
                "full_name": student.full_name,
                "email": student.email,
                "enrolled_at": format_iso_utc(enrollment.enrolled_at),
                "completed_quizzes": int(completed_count),
                "total_quizzes": total_quizzes,
                "avg_score": avg_score,
            }
        )
    return students


def get_course_detail(course_id: int, user):
    """Lấy chi tiết khóa học, bài giảng, bài kiểm tra và học viên (nếu có quyền)."""
    course = db.session.get(Course, course_id)
    if not course:
        return None, "NOT_FOUND", "Không tìm thấy khóa học", 404

    teachers = _fetch_course_teachers_map([course_id]).get(course_id, [])
    is_teacher = user.role == "teacher" and any(
        t["id"] == user.id for t in teachers
    )
    if user.role == "teacher" and not is_teacher:
        return None, "FORBIDDEN", "Không có quyền truy cập khóa học này", 403

    can_manage = user.role == "admin" or is_teacher
    enrolled = is_enrolled_learner(user, course_id)
    can_view_content = can_manage or enrolled

    lectures = (
        Lecture.query.filter_by(course_id=course_id)
        .order_by(Lecture.order_index.asc(), Lecture.id.asc())
        .all()
    )
    # Ẩn nội dung bài giảng nếu Learner chưa ghi danh, nhưng giữ metadata cho UI
    serialized_lectures = [
        lec.to_dict(include_content=can_view_content) for lec in lectures
    ]

    quizzes = (
        Quiz.query.filter_by(course_id=course_id).order_by(Quiz.id.asc()).all()
    )
    quiz_ids = [q.id for q in quizzes]
    question_counts = (
        dict(
            db.session.query(
                QuizQuestion.quiz_id, func.count(QuizQuestion.id)
            )
            .filter(QuizQuestion.quiz_id.in_(quiz_ids))
            .group_by(QuizQuestion.quiz_id)
            .all()
        )
        if quiz_ids
        else {}
    )
    serialized_quizzes = [
        q.to_summary_dict(question_count=question_counts.get(q.id, 0))
        for q in quizzes
    ]

    course_summary = {
        "id": course.id,
        "title": course.title,
        "description": course.description or "",
        "created_by": course.created_by,
        "created_at": format_iso_utc(course.created_at),
        "teachers": teachers,
        "is_enrolled": enrolled,
        "is_pending": user.role == "learner" and not enrolled
        and db.session.get(EnrollmentRequest, (course_id, user.id)) is not None,
        "lecture_count": len(lectures),
        "quiz_count": len(quizzes),
    }

    payload = {
        "course": course_summary,
        "lectures": serialized_lectures,
        "quizzes": serialized_quizzes,
    }
    if is_teacher:
        pending = (
            db.session.query(User.id, User.full_name, User.email)
            .join(EnrollmentRequest, EnrollmentRequest.user_id == User.id)
            .filter(EnrollmentRequest.course_id == course_id, User.role == "learner")
            .order_by(User.id)
        )
        payload["pending_students"] = [dict(row._mapping) for row in pending]
    if can_manage:
        payload["students"] = _build_course_students(course_id, len(quizzes))

    return payload, None, None, 200


def enroll_learner_in_course(course_id: int, user):
    if not db.session.get(Course, course_id):
        return None, "NOT_FOUND", "Không tìm thấy khóa học", 404

    key = (course_id, user.id)
    approved = {"message": "Bạn đã vào lớp", "is_enrolled": True, "is_pending": False}
    pending = {"message": "Đã gửi yêu cầu, đang chờ giáo viên duyệt", "is_enrolled": False, "is_pending": True}
    if db.session.get(Enrollment, key):
        return approved, None, None, 200
    if db.session.get(EnrollmentRequest, key):
        return pending, None, None, 200

    db.session.add(EnrollmentRequest(course_id=course_id, user_id=user.id))
    try:
        db.session.flush()
        # A teacher may have approved an earlier request during this retry.
        if db.session.get(Enrollment, key):
            db.session.rollback()
            return approved, None, None, 200
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        if db.session.get(Enrollment, key):
            return approved, None, None, 200
        if db.session.get(EnrollmentRequest, key):
            return pending, None, None, 200
        raise
    return pending, None, None, 201


def review_enrollment(course_id, student_id, decision, user):
    if not is_course_teacher(user, course_id):
        return error_response("FORBIDDEN", "Bạn không phụ trách khóa học này", 403)
    if decision not in ("approve", "reject"):
        return error_response("VALIDATION_ERROR", "Lựa chọn không hợp lệ", 400)

    removed = EnrollmentRequest.query.filter_by(
        course_id=course_id, user_id=student_id
    ).delete(synchronize_session=False)
    if not removed:
        return error_response("NOT_FOUND", "Yêu cầu không còn chờ duyệt", 404)
    if decision == "approve":
        student = db.session.get(User, student_id)
        if not student or student.role != "learner":
            db.session.rollback()
            return error_response("FORBIDDEN", "Tài khoản không phải học viên", 403)
        db.session.add(Enrollment(course_id=course_id, user_id=student_id))
    db.session.commit()
    return jsonify({"is_enrolled": decision == "approve"}), 200
