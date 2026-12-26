"""Courses business logic & shared TV2 scope helpers – Contract 1 & 3."""

from collections import defaultdict
from datetime import datetime, timezone
import math

from flask import jsonify
from sqlalchemy import case, func, or_
from sqlalchemy.exc import IntegrityError

from app.admin.models import AuditLog
from app.auth.models import User
from app.core.database import db
from app.courses.models import Course, CourseTeacher, Enrollment, EnrollmentRequest
from app.lectures.models import CourseMaterial, Lecture, LectureCompletion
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


def _build_progress_dict(
    completed_lectures: int,
    total_lectures: int,
    completed_quizzes: int,
    total_quizzes: int,
    next_lecture_id: int | None = None,
) -> dict:
    total_items = total_lectures + total_quizzes
    completed_items = completed_lectures + completed_quizzes
    progress_percent = (
        round((completed_items / total_items) * 100) if total_items > 0 else 0
    )
    return {
        "completed_lectures": completed_lectures,
        "total_lectures": total_lectures,
        "completed_quizzes": completed_quizzes,
        "total_quizzes": total_quizzes,
        "progress_percent": progress_percent,
        "next_lecture_id": next_lecture_id,
    }


def compute_courses_progress_map(
    course_ids: list[int], user_id: int
) -> dict[int, dict]:
    """Tính tiến độ học tập theo lô cho danh sách khóa học của 1 học viên."""
    if not course_ids:
        return {}

    lecture_rows = (
        db.session.query(Lecture.course_id, Lecture.id)
        .filter(Lecture.course_id.in_(course_ids))
        .order_by(Lecture.course_id.asc(), Lecture.order_index.asc(), Lecture.id.asc())
        .all()
    )
    lectures_by_course: dict[int, list[int]] = defaultdict(list)
    all_lecture_ids: list[int] = []
    for cid, lid in lecture_rows:
        lectures_by_course[cid].append(lid)
        all_lecture_ids.append(lid)

    completed_lecture_ids: set[int] = set()
    if all_lecture_ids:
        completed_lecture_ids = {
            row[0]
            for row in db.session.query(LectureCompletion.lecture_id)
            .filter(
                LectureCompletion.user_id == user_id,
                LectureCompletion.lecture_id.in_(all_lecture_ids),
            )
            .all()
        }

    quiz_counts = dict(
        db.session.query(Quiz.course_id, func.count(Quiz.id))
        .filter(Quiz.course_id.in_(course_ids))
        .group_by(Quiz.course_id)
        .all()
    )
    completed_quiz_counts = dict(
        db.session.query(Quiz.course_id, func.count(func.distinct(QuizAttempt.quiz_id)))
        .join(Quiz, Quiz.id == QuizAttempt.quiz_id)
        .filter(
            QuizAttempt.user_id == user_id,
            QuizAttempt.status == "submitted",
            Quiz.course_id.in_(course_ids),
        )
        .group_by(Quiz.course_id)
        .all()
    )

    progress_map: dict[int, dict] = {}
    for cid in course_ids:
        lec_ids = lectures_by_course.get(cid, [])
        done_lecs = sum(1 for lid in lec_ids if lid in completed_lecture_ids)
        next_lec = next((lid for lid in lec_ids if lid not in completed_lecture_ids), None)
        total_quizzes = int(quiz_counts.get(cid, 0))
        done_quizzes = int(completed_quiz_counts.get(cid, 0))
        progress_map[cid] = _build_progress_dict(
            done_lecs, len(lec_ids), done_quizzes, total_quizzes, next_lec
        )
    return progress_map


def compute_course_progress(course_id: int, user_id: int) -> dict:
    """Tính tiến độ học tập cho 1 khóa học của học viên."""
    return compute_courses_progress_map([course_id], user_id).get(
        course_id, _build_progress_dict(0, 0, 0, 0, None)
    )


def list_courses_for_user(
    user,
    q: str | None = None,
    page: int | None = None,
    limit: int | None = None,
):
    """Liệt kê khóa học theo vai trò, hỗ trợ tìm kiếm, phân trang & tiến độ."""
    if user.role == "teacher":
        query = (
            Course.query.join(
                CourseTeacher, CourseTeacher.course_id == Course.id
            )
            .filter(CourseTeacher.user_id == user.id)
        )
    else:
        query = Course.query

    if q and q.strip():
        pattern = f"%{q.strip()}%"
        query = query.filter(
            or_(Course.title.ilike(pattern), Course.description.ilike(pattern))
        )

    query = query.order_by(Course.id.asc())

    pagination = None
    if page is not None or limit is not None:
        safe_page = max(1, page or 1)
        safe_limit = min(100, max(1, limit or 12))
        total = query.count()
        courses = query.offset((safe_page - 1) * safe_limit).limit(safe_limit).all()
        pagination = {
            "page": safe_page,
            "limit": safe_limit,
            "total": total,
            "total_pages": math.ceil(total / safe_limit) if total > 0 else 1,
        }
    else:
        courses = query.all()

    if not courses:
        return [], pagination

    course_ids = [c.id for c in courses]
    teachers_map = _fetch_course_teachers_map(course_ids)

    pending_ids = set()
    enrolled_ids: set[int] = set()
    progress_map: dict[int, dict] = {}
    if user.role == "learner":
        pending_ids = {
            row.course_id
            for row in EnrollmentRequest.query.filter(
                EnrollmentRequest.user_id == user.id,
                EnrollmentRequest.course_id.in_(course_ids),
            ).all()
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
        if enrolled_ids:
            progress_map = compute_courses_progress_map(
                list(enrolled_ids), user.id
            )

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

    items = [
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
            "progress": progress_map.get(course.id) if course.id in enrolled_ids else None,
        }
        for course in courses
    ]
    return items, pagination


def _build_course_students(
    course_id: int, total_lectures: int, total_quizzes: int
) -> list[dict]:
    """Tổng hợp danh sách học viên ghi danh và tiến độ bài giảng/quiz (cho Teacher/Admin)."""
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
            .filter(
                Quiz.course_id == course_id,
                QuizAttempt.status == "submitted",
            )
            .group_by(QuizAttempt.user_id)
            .all()
        )
        stats_by_user = {
            uid: (completed_count, avg_pct)
            for uid, completed_count, avg_pct in stat_rows
        }

    lec_done_by_user: dict[int, int] = {}
    if total_lectures > 0:
        lec_rows = (
            db.session.query(
                LectureCompletion.user_id,
                func.count(LectureCompletion.lecture_id),
            )
            .join(Lecture, Lecture.id == LectureCompletion.lecture_id)
            .filter(Lecture.course_id == course_id)
            .group_by(LectureCompletion.user_id)
            .all()
        )
        lec_done_by_user = {uid: int(cnt) for uid, cnt in lec_rows}

    total_items = total_lectures + total_quizzes
    students = []
    for enrollment, student in enrollment_rows:
        completed_quizzes, avg_pct = stats_by_user.get(student.id, (0, None))
        completed_quizzes = int(completed_quizzes)
        completed_lectures = lec_done_by_user.get(student.id, 0)
        avg_score = round(float(avg_pct), 1) if avg_pct is not None else None
        progress_percent = (
            round(((completed_lectures + completed_quizzes) / total_items) * 100)
            if total_items > 0
            else 0
        )
        students.append(
            {
                "id": student.id,
                "full_name": student.full_name,
                "email": student.email,
                "enrolled_at": format_iso_utc(enrollment.enrolled_at),
                "completed_lectures": completed_lectures,
                "total_lectures": total_lectures,
                "completed_quizzes": completed_quizzes,
                "total_quizzes": total_quizzes,
                "progress_percent": progress_percent,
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
    completed_lec_ids: set[int] = set()
    if enrolled and lectures:
        completed_lec_ids = {
            row[0]
            for row in db.session.query(LectureCompletion.lecture_id)
            .filter(
                LectureCompletion.user_id == user.id,
                LectureCompletion.lecture_id.in_([lec.id for lec in lectures]),
            )
            .all()
        }
    # Ẩn nội dung bài giảng nếu Learner chưa ghi danh, nhưng giữ metadata cho UI
    serialized_lectures = [
        lec.to_dict(
            include_content=can_view_content,
            is_completed=(lec.id in completed_lec_ids) if enrolled else False,
        )
        for lec in lectures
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
    attempt_counts = (
        dict(
            db.session.query(
                QuizAttempt.quiz_id, func.count(QuizAttempt.id)
            )
            .join(
                Enrollment,
                (Enrollment.course_id == course_id)
                & (Enrollment.user_id == QuizAttempt.user_id),
            )
            .filter(
                QuizAttempt.quiz_id.in_(quiz_ids),
                QuizAttempt.status == "submitted",
            )
            .group_by(QuizAttempt.quiz_id)
            .all()
        )
        if quiz_ids
        else {}
    )
    completed_quiz_ids: set[int] = set()
    my_attempts_by_quiz: dict[int, list[dict]] = defaultdict(list)
    if enrolled and quiz_ids:
        my_attempt_rows = (
            QuizAttempt.query.filter(
                QuizAttempt.user_id == user.id,
                QuizAttempt.status == "submitted",
                QuizAttempt.quiz_id.in_(quiz_ids),
            )
            .order_by(QuizAttempt.submitted_at.desc(), QuizAttempt.id.desc())
            .all()
        )
        for att in my_attempt_rows:
            completed_quiz_ids.add(att.quiz_id)
            my_attempts_by_quiz[att.quiz_id].append(
                {
                    "attempt_id": att.id,
                    "score": att.score,
                    "max_score": att.max_score,
                    "submitted_at": format_iso_utc(att.submitted_at),
                }
            )

    serialized_quizzes = [
        {
            **q.to_summary_dict(question_count=question_counts.get(q.id, 0)),
            "attempt_count": int(attempt_counts.get(q.id, 0)),
            "is_completed": (q.id in completed_quiz_ids) if enrolled else False,
            **({"my_attempts": my_attempts_by_quiz.get(q.id, [])} if enrolled else {}),
        }
        for q in quizzes
    ]

    progress = None
    if enrolled:
        next_lec = next(
            (lec.id for lec in lectures if lec.id not in completed_lec_ids),
            None,
        )
        progress = _build_progress_dict(
            len(completed_lec_ids),
            len(lectures),
            len(completed_quiz_ids),
            len(quizzes),
            next_lec,
        )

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
        "progress": progress,
    }

    serialized_materials = []
    if can_view_content:
        material_rows = (
            CourseMaterial.query.filter_by(course_id=course_id)
            .order_by(CourseMaterial.chapter.asc(), CourseMaterial.id.asc())
            .all()
        )
        serialized_materials = [m.to_dict() for m in material_rows]

    payload = {
        "course": course_summary,
        "lectures": serialized_lectures,
        "quizzes": serialized_quizzes,
        "materials": serialized_materials,
    }
    if can_manage:
        pending = (
            db.session.query(User.id, User.full_name, User.email)
            .join(EnrollmentRequest, EnrollmentRequest.user_id == User.id)
            .filter(EnrollmentRequest.course_id == course_id, User.role == "learner")
            .order_by(User.id)
        )
        payload["pending_students"] = [dict(row._mapping) for row in pending]
        payload["students"] = _build_course_students(
            course_id, len(lectures), len(quizzes)
        )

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
    if not can_manage_course(user, course_id):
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


def leave_or_cancel_enrollment(course_id: int, user):
    """Learner tự hủy yêu cầu chờ duyệt hoặc rời khỏi khóa học đã tham gia."""
    if not db.session.get(Course, course_id):
        return None, "NOT_FOUND", "Không tìm thấy khóa học", 404

    removed_req = EnrollmentRequest.query.filter_by(
        course_id=course_id, user_id=user.id
    ).delete(synchronize_session=False)
    removed_enr = Enrollment.query.filter_by(
        course_id=course_id, user_id=user.id
    ).delete(synchronize_session=False)

    if not removed_req and not removed_enr:
        db.session.rollback()
        return (
            None,
            "NOT_FOUND",
            "Bạn chưa đăng ký hoặc gửi yêu cầu cho khóa học này",
            404,
        )

    if removed_enr:
        quiz_ids = [
            q_id
            for (q_id,) in db.session.query(Quiz.id)
            .filter_by(course_id=course_id)
            .all()
        ]
        if quiz_ids:
            QuizAttempt.query.filter(
                QuizAttempt.quiz_id.in_(quiz_ids),
                QuizAttempt.user_id == user.id,
                QuizAttempt.status == "in_progress",
            ).delete(synchronize_session=False)

    db.session.commit()
    msg = (
        "Đã rời khỏi khóa học"
        if removed_enr
        else "Đã hủy yêu cầu tham gia khóa học"
    )
    return (
        {"message": msg, "is_enrolled": False, "is_pending": False},
        None,
        None,
        200,
    )


def remove_student_from_course(course_id: int, student_id: int, user):
    """Teacher phụ trách / Admin gỡ học viên khỏi lớp học."""
    if not db.session.get(Course, course_id):
        return None, "NOT_FOUND", "Không tìm thấy khóa học", 404

    if not can_manage_course(user, course_id):
        return None, "FORBIDDEN", "Bạn không có quyền quản lý khóa học này", 403

    removed = Enrollment.query.filter_by(
        course_id=course_id, user_id=student_id
    ).delete(synchronize_session=False)
    if not removed:
        db.session.rollback()
        return None, "NOT_FOUND", "Học viên không nằm trong lớp học này", 404

    quiz_ids = [
        q_id
        for (q_id,) in db.session.query(Quiz.id)
        .filter_by(course_id=course_id)
        .all()
    ]
    if quiz_ids:
        QuizAttempt.query.filter(
            QuizAttempt.quiz_id.in_(quiz_ids),
            QuizAttempt.user_id == student_id,
            QuizAttempt.status == "in_progress",
        ).delete(synchronize_session=False)

    db.session.commit()
    return (
        {"message": "Đã gỡ học viên khỏi lớp", "removed_user_id": student_id},
        None,
        None,
        200,
    )


def get_user_dashboard(user) -> dict:
    """Tổng hợp dữ liệu dashboard trang cá nhân theo vai trò (1 request)."""
    if user.role == "learner":
        enrolled_rows = (
            db.session.query(Course, Enrollment.enrolled_at)
            .join(Enrollment, Enrollment.course_id == Course.id)
            .filter(Enrollment.user_id == user.id)
            .order_by(Enrollment.enrolled_at.desc())
            .all()
        )
        enrolled_ids = [c.id for c, _ in enrolled_rows]
        teachers_map = _fetch_course_teachers_map(enrolled_ids)
        progress_map = compute_courses_progress_map(enrolled_ids, user.id)

        enrolled_courses = []
        completed_courses_count = 0
        for course, enrolled_at in enrolled_rows:
            prog = progress_map.get(
                course.id, _build_progress_dict(0, 0, 0, 0, None)
            )
            if (
                prog["total_lectures"] + prog["total_quizzes"] > 0
                and prog["progress_percent"] == 100
            ):
                completed_courses_count += 1
            enrolled_courses.append(
                {
                    "id": course.id,
                    "title": course.title,
                    "description": course.description or "",
                    "teachers": teachers_map.get(course.id, []),
                    "enrolled_at": format_iso_utc(enrolled_at),
                    "progress": prog,
                }
            )

        pending_rows = (
            db.session.query(Course)
            .join(EnrollmentRequest, EnrollmentRequest.course_id == Course.id)
            .filter(EnrollmentRequest.user_id == user.id)
            .order_by(Course.id.asc())
            .all()
        )
        pending_ids = [c.id for c in pending_rows]
        pending_teachers = _fetch_course_teachers_map(pending_ids)
        pending_courses = [
            {
                "id": c.id,
                "title": c.title,
                "description": c.description or "",
                "teachers": pending_teachers.get(c.id, []),
            }
            for c in pending_rows
        ]

        avg_expr = func.avg(
            case(
                (
                    QuizAttempt.max_score > 0,
                    (QuizAttempt.score * 100.0) / QuizAttempt.max_score,
                ),
                else_=None,
            )
        )
        total_attempts, avg_pct = (
            db.session.query(func.count(QuizAttempt.id), avg_expr)
            .join(Quiz, Quiz.id == QuizAttempt.quiz_id)
            .join(
                Enrollment,
                (Enrollment.course_id == Quiz.course_id)
                & (Enrollment.user_id == user.id),
            )
            .filter(
                QuizAttempt.user_id == user.id,
                QuizAttempt.status == "submitted",
            )
            .first()
        )
        recent_rows = (
            db.session.query(QuizAttempt, Quiz.title, Quiz.course_id, Course.title)
            .join(Quiz, Quiz.id == QuizAttempt.quiz_id)
            .join(Course, Course.id == Quiz.course_id)
            .join(
                Enrollment,
                (Enrollment.course_id == Quiz.course_id)
                & (Enrollment.user_id == user.id),
            )
            .filter(
                QuizAttempt.user_id == user.id,
                QuizAttempt.status == "submitted",
            )
            .order_by(QuizAttempt.submitted_at.desc(), QuizAttempt.id.desc())
            .limit(5)
            .all()
        )
        recent_attempts = [
            {
                "attempt_id": a.id,
                "quiz_id": a.quiz_id,
                "quiz_title": q_title,
                "course_id": cid,
                "course_title": c_title,
                "score": a.score,
                "max_score": a.max_score,
                "submitted_at": format_iso_utc(a.submitted_at),
            }
            for a, q_title, cid, c_title in recent_rows
        ]

        return {
            "role": "learner",
            "stats": {
                "enrolled_count": len(enrolled_courses),
                "pending_count": len(pending_courses),
                "completed_courses_count": completed_courses_count,
                "avg_quiz_score": round(float(avg_pct), 1)
                if avg_pct is not None
                else None,
                "total_attempts": int(total_attempts or 0),
            },
            "enrolled_courses": enrolled_courses,
            "pending_courses": pending_courses,
            "recent_attempts": recent_attempts,
        }

    if user.role == "teacher":
        courses = (
            Course.query.join(CourseTeacher, CourseTeacher.course_id == Course.id)
            .filter(CourseTeacher.user_id == user.id)
            .order_by(Course.id.asc())
            .all()
        )
        course_ids = [c.id for c in courses]
        student_counts = (
            dict(
                db.session.query(Enrollment.course_id, func.count(Enrollment.user_id))
                .filter(Enrollment.course_id.in_(course_ids))
                .group_by(Enrollment.course_id)
                .all()
            )
            if course_ids
            else {}
        )
        pending_counts = (
            dict(
                db.session.query(
                    EnrollmentRequest.course_id,
                    func.count(EnrollmentRequest.user_id),
                )
                .filter(EnrollmentRequest.course_id.in_(course_ids))
                .group_by(EnrollmentRequest.course_id)
                .all()
            )
            if course_ids
            else {}
        )
        lecture_counts = (
            dict(
                db.session.query(Lecture.course_id, func.count(Lecture.id))
                .filter(Lecture.course_id.in_(course_ids))
                .group_by(Lecture.course_id)
                .all()
            )
            if course_ids
            else {}
        )
        quiz_counts = (
            dict(
                db.session.query(Quiz.course_id, func.count(Quiz.id))
                .filter(Quiz.course_id.in_(course_ids))
                .group_by(Quiz.course_id)
                .all()
            )
            if course_ids
            else {}
        )
        teaching_courses = [
            {
                "id": c.id,
                "title": c.title,
                "description": c.description or "",
                "student_count": int(student_counts.get(c.id, 0)),
                "pending_count": int(pending_counts.get(c.id, 0)),
                "lecture_count": int(lecture_counts.get(c.id, 0)),
                "quiz_count": int(quiz_counts.get(c.id, 0)),
            }
            for c in courses
        ]
        return {
            "role": "teacher",
            "stats": {
                "teaching_courses_count": len(teaching_courses),
                "total_students": sum(c["student_count"] for c in teaching_courses),
                "pending_requests_count": sum(c["pending_count"] for c in teaching_courses),
                "total_lectures": sum(c["lecture_count"] for c in teaching_courses),
                "total_quizzes": sum(c["quiz_count"] for c in teaching_courses),
            },
            "teaching_courses": teaching_courses,
        }

    # Admin dashboard
    role_counts = dict(
        db.session.query(User.role, func.count(User.id))
        .group_by(User.role)
        .all()
    )
    total_courses = int(db.session.query(func.count(Course.id)).scalar() or 0)
    total_enrollments = int(db.session.query(func.count(Enrollment.user_id)).scalar() or 0)
    total_attempts = int(
        db.session.query(func.count(QuizAttempt.id))
        .filter(QuizAttempt.status == "submitted")
        .scalar()
        or 0
    )
    recent_logs = [
        log.to_dict()
        for log in AuditLog.query.order_by(
            AuditLog.created_at.desc(), AuditLog.id.desc()
        )
        .limit(5)
        .all()
    ]
    return {
        "role": "admin",
        "stats": {
            "total_users": int(sum(role_counts.values())),
            "admin_count": int(role_counts.get("admin", 0)),
            "teacher_count": int(role_counts.get("teacher", 0)),
            "learner_count": int(role_counts.get("learner", 0)),
            "total_courses": total_courses,
            "total_enrollments": total_enrollments,
            "total_attempts": total_attempts,
        },
        "recent_logs": recent_logs,
    }
