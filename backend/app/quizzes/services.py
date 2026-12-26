"""Quizzes business logic, answer hiding & server-side grading – Contract 1 & 3 (TV2)."""

from datetime import datetime, timedelta, timezone

from app.auth.models import User
from app.core.database import db
from app.courses.models import Course, Enrollment
from app.courses.services import (
    can_access_course_content,
    can_manage_course,
    format_iso_utc,
    is_enrolled_learner,
)
from app.quizzes.models import Quiz, QuizAttempt, QuizQuestion

QUIZ_GRACE_SECONDS = 30


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _parse_int(value, field_name: str):
    """Chuyển đổi và kiểm tra giá trị số nguyên hợp lệ (loại trừ bool, float)."""
    if isinstance(value, bool):
        return None, f"{field_name} phải là số nguyên"
    if isinstance(value, int):
        return value, None
    if isinstance(value, str):
        s = value.strip()
        if s and s.isascii() and (s.isdigit() or (s[0] in "+-" and s[1:].isdigit())):
            return int(s), None
    return None, f"{field_name} phải là số nguyên"


def _validate_quiz_title(raw_title):
    if not isinstance(raw_title, str) or not raw_title.strip():
        return None, "Tiêu đề bài kiểm tra là bắt buộc"
    title = raw_title.strip()
    if len(title) > 255:
        return None, "Tiêu đề bài kiểm tra không được vượt quá 255 ký tự"
    return title, None


def _validate_quiz_chapter(raw_chapter):
    if raw_chapter is None:
        return "", None
    if not isinstance(raw_chapter, str):
        return None, "Tên chương phải là chuỗi văn bản"
    chapter = raw_chapter.strip()
    if len(chapter) > 255:
        return None, "Tên chương không được vượt quá 255 ký tự"
    return chapter, None


def _validate_quiz_due_at(raw_due_at):
    if raw_due_at is None or (isinstance(raw_due_at, str) and not raw_due_at.strip()):
        return None, None
    if not isinstance(raw_due_at, str):
        return None, "due_at phải là chuỗi ngày giờ ISO-8601 hợp lệ"
    raw = raw_due_at.strip()
    if raw.endswith("Z"):
        raw = raw[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(raw)
    except ValueError:
        return None, "due_at phải là chuỗi ngày giờ ISO-8601 hợp lệ"
    return _ensure_utc(dt), None


def _validate_quiz_duration(raw_duration):
    if raw_duration is None:
        raw_duration = 15
    duration_minutes, err = _parse_int(raw_duration, "duration_minutes")
    if err or duration_minutes < 1 or duration_minutes > 300:
        return None, "duration_minutes phải là số nguyên từ 1 đến 300"
    return duration_minutes, None


def _validate_quiz_questions(raw_questions):
    if not isinstance(raw_questions, list) or len(raw_questions) == 0:
        return None, "Cần nhập ít nhất 1 câu hỏi cho bài kiểm tra"

    validated_questions = []
    for idx, raw_q in enumerate(raw_questions, start=1):
        if not isinstance(raw_q, dict):
            return None, f"Câu hỏi #{idx} không đúng định dạng"

        raw_text = raw_q.get("question_text")
        if not isinstance(raw_text, str) or not raw_text.strip():
            return None, f"Câu hỏi #{idx} thiếu nội dung question_text"

        raw_options = raw_q.get("options")
        if not isinstance(raw_options, list) or len(raw_options) < 2:
            return None, f"Câu hỏi #{idx} cần ít nhất 2 phương án trả lời"

        options = []
        for opt in raw_options:
            if not isinstance(opt, str) or not opt.strip():
                return (
                    None,
                    f"Câu hỏi #{idx} có phương án trả lời trống hoặc không hợp lệ",
                )
            options.append(opt.strip())

        if "correct_index" not in raw_q:
            return None, f"Câu hỏi #{idx} thiếu correct_index"
        correct_index, err = _parse_int(
            raw_q.get("correct_index"), f"questions[{idx}].correct_index"
        )
        if err or correct_index < 0 or correct_index >= len(options):
            return (
                None,
                f"Câu hỏi #{idx} có correct_index nằm ngoài phạm vi phương án",
            )

        validated_questions.append(
            {
                "question_text": raw_text.strip(),
                "options": options,
                "correct_index": correct_index,
            }
        )
    return validated_questions, None


def create_quiz(course_id: int, data: dict):
    """Tạo bài kiểm tra trắc nghiệm và danh sách câu hỏi trong 1 transaction."""
    course = db.session.get(Course, course_id)
    if not course:
        return None, "NOT_FOUND", "Không tìm thấy khóa học", 404

    title, err = _validate_quiz_title(data.get("title"))
    if err:
        return None, "BAD_REQUEST", err, 400

    chapter, err = _validate_quiz_chapter(data.get("chapter", ""))
    if err:
        return None, "BAD_REQUEST", err, 400

    due_at, err = _validate_quiz_due_at(data.get("due_at"))
    if err:
        return None, "BAD_REQUEST", err, 400

    duration_minutes, err = _validate_quiz_duration(data.get("duration_minutes", 15))
    if err:
        return None, "BAD_REQUEST", err, 400

    validated_questions, err = _validate_quiz_questions(data.get("questions"))
    if err:
        return None, "BAD_REQUEST", err, 400

    quiz = Quiz(
        course_id=course_id,
        title=title,
        chapter=chapter,
        duration_minutes=duration_minutes,
        due_at=due_at,
    )
    db.session.add(quiz)
    db.session.flush()

    for q_data in validated_questions:
        db.session.add(
            QuizQuestion(
                quiz_id=quiz.id,
                question_text=q_data["question_text"],
                options_json=q_data["options"],
                correct_index=q_data["correct_index"],
            )
        )

    db.session.commit()
    return quiz.to_dict(include_answers=True), None, None, 201


def update_quiz(quiz_id: int, data: dict, user):
    """Cập nhật bài kiểm tra; khóa sửa câu hỏi nếu đã có học viên nộp bài."""
    quiz = db.session.get(Quiz, quiz_id)
    if not quiz:
        return None, "NOT_FOUND", "Không tìm thấy bài kiểm tra", 404

    if not can_manage_course(user, quiz.course_id):
        return (
            None,
            "FORBIDDEN",
            "Không có quyền chỉnh sửa bài kiểm tra này",
            403,
        )

    if "title" in data:
        title, err = _validate_quiz_title(data.get("title"))
        if err:
            return None, "BAD_REQUEST", err, 400
        quiz.title = title

    if "chapter" in data:
        chapter, err = _validate_quiz_chapter(data.get("chapter"))
        if err:
            return None, "BAD_REQUEST", err, 400
        quiz.chapter = chapter

    if "due_at" in data:
        due_at, err = _validate_quiz_due_at(data.get("due_at"))
        if err:
            return None, "BAD_REQUEST", err, 400
        quiz.due_at = due_at

    if "duration_minutes" in data:
        duration_minutes, err = _validate_quiz_duration(data.get("duration_minutes"))
        if err:
            return None, "BAD_REQUEST", err, 400
        quiz.duration_minutes = duration_minutes

    if "questions" in data:
        has_attempts = (
            QuizAttempt.query.join(
                Enrollment,
                (Enrollment.course_id == quiz.course_id)
                & (Enrollment.user_id == QuizAttempt.user_id),
            )
            .filter(
                QuizAttempt.quiz_id == quiz.id,
                QuizAttempt.status == "submitted",
            )
            .first()
            is not None
        )
        if has_attempts:
            db.session.rollback()
            return (
                None,
                "CONFLICT",
                "Không thể thay đổi câu hỏi vì đã có học viên nộp bài. Bạn chỉ có thể sửa tiêu đề hoặc thời lượng.",
                409,
            )
        validated_questions, err = _validate_quiz_questions(data.get("questions"))
        if err:
            db.session.rollback()
            return None, "BAD_REQUEST", err, 400
        QuizQuestion.query.filter_by(quiz_id=quiz.id).delete(
            synchronize_session=False
        )
        for q_data in validated_questions:
            db.session.add(
                QuizQuestion(
                    quiz_id=quiz.id,
                    question_text=q_data["question_text"],
                    options_json=q_data["options"],
                    correct_index=q_data["correct_index"],
                )
            )

    db.session.commit()
    return quiz.to_dict(include_answers=True), None, None, 200


def delete_quiz(quiz_id: int, user):
    """Xóa bài kiểm tra (chỉ Teacher phụ trách khóa / Admin)."""
    quiz = db.session.get(Quiz, quiz_id)
    if not quiz:
        return None, "NOT_FOUND", "Không tìm thấy bài kiểm tra", 404

    if not can_manage_course(user, quiz.course_id):
        return None, "FORBIDDEN", "Không có quyền xóa bài kiểm tra này", 403

    db.session.delete(quiz)
    db.session.commit()
    return {"message": "Đã xóa bài kiểm tra"}, None, None, 200


def _resolve_active_attempt(quiz: Quiz, user_id: int, now: datetime) -> dict | None:
    """Kiểm tra phiên in_progress hiện tại; tự động chốt 0 điểm nếu đã quá hạn."""
    due_utc = _ensure_utc(quiz.due_at) if quiz.due_at is not None else None
    duration = timedelta(minutes=quiz.duration_minutes)
    grace = timedelta(seconds=QUIZ_GRACE_SECONDS)

    active = (
        QuizAttempt.query.filter_by(
            quiz_id=quiz.id, user_id=user_id, status="in_progress"
        )
        .order_by(QuizAttempt.id.desc())
        .first()
    )
    if not active or active.started_at is None:
        return None

    started_utc = _ensure_utc(active.started_at)
    expires_at = started_utc + duration
    if due_utc is not None and due_utc < expires_at:
        expires_at = due_utc

    if now < expires_at + grace:
        remaining = max(0, int((expires_at - now).total_seconds()))
        return {
            "attempt_id": active.id,
            "quiz_id": quiz.id,
            "started_at": format_iso_utc(started_utc),
            "expires_at": format_iso_utc(expires_at),
            "remaining_seconds": remaining,
            "status": "in_progress",
        }

    # Phiên cũ đã quá hạn cả thời gian bù trễ -> đóng lại thành submitted 0 điểm
    active.status = "submitted"
    active.score = 0.0
    active.submitted_at = expires_at
    db.session.commit()
    return None


def get_quiz_for_user(quiz_id: int, user):
    """Lấy đề bài kiểm tra; tuyệt đối ẩn correct_index đối với Learner."""
    quiz = db.session.get(Quiz, quiz_id)
    if not quiz:
        return None, "NOT_FOUND", "Không tìm thấy bài kiểm tra", 404

    can_manage = can_manage_course(user, quiz.course_id)
    if not (can_manage or is_enrolled_learner(user, quiz.course_id)):
        return (
            None,
            "FORBIDDEN",
            "Bạn cần đăng ký khóa học để xem bài kiểm tra này",
            403,
        )

    payload = quiz.to_dict(include_answers=can_manage)
    if user.role == "learner":
        payload["active_attempt"] = _resolve_active_attempt(
            quiz, user.id, datetime.now(timezone.utc)
        )
    return payload, None, None, 200


def start_quiz_attempt(quiz_id: int, user):
    """Khởi tạo hoặc khôi phục phiên làm bài có đồng hồ tính giờ phía server."""
    quiz = db.session.get(Quiz, quiz_id)
    if not quiz:
        return None, "NOT_FOUND", "Không tìm thấy bài kiểm tra", 404

    if not is_enrolled_learner(user, quiz.course_id):
        return None, "FORBIDDEN", "Bạn chưa đăng ký khóa học này", 403

    now = datetime.now(timezone.utc)
    due_utc = _ensure_utc(quiz.due_at) if quiz.due_at is not None else None
    if due_utc is not None and now > due_utc:
        return (
            None,
            "QUIZ_CLOSED",
            "Bài kiểm tra này đã quá hạn nộp",
            409,
        )

    duration = timedelta(minutes=quiz.duration_minutes)
    grace = timedelta(seconds=QUIZ_GRACE_SECONDS)

    active = (
        QuizAttempt.query.filter_by(
            quiz_id=quiz.id, user_id=user.id, status="in_progress"
        )
        .order_by(QuizAttempt.id.desc())
        .first()
    )
    if active and active.started_at is not None:
        started_utc = _ensure_utc(active.started_at)
        expires_at = started_utc + duration
        if due_utc is not None and due_utc < expires_at:
            expires_at = due_utc
        if now < expires_at + grace:
            remaining = max(0, int((expires_at - now).total_seconds()))
            return (
                {
                    "attempt_id": active.id,
                    "quiz_id": quiz.id,
                    "started_at": format_iso_utc(started_utc),
                    "expires_at": format_iso_utc(expires_at),
                    "remaining_seconds": remaining,
                    "status": "in_progress",
                },
                None,
                None,
                200,
            )
        # Phiên cũ đã quá hạn cả thời gian bù trễ -> đóng lại thành submitted 0 điểm
        active.status = "submitted"
        active.score = 0.0
        active.submitted_at = expires_at
        db.session.flush()

    expires_at = now + duration
    if due_utc is not None and due_utc < expires_at:
        expires_at = due_utc
    attempt = QuizAttempt(
        quiz_id=quiz.id,
        user_id=user.id,
        answers_json=[],
        score=0.0,
        max_score=float(len(quiz.questions)),
        started_at=now,
        submitted_at=now,
        status="in_progress",
    )
    db.session.add(attempt)
    db.session.commit()

    return (
        {
            "attempt_id": attempt.id,
            "quiz_id": quiz.id,
            "started_at": format_iso_utc(now),
            "expires_at": format_iso_utc(expires_at),
            "remaining_seconds": max(0, int((expires_at - now).total_seconds())),
            "status": "in_progress",
        },
        None,
        None,
        201,
    )


def submit_quiz_attempt(quiz_id: int, data: dict, user):
    """Nộp bài và chấm điểm tự động phía server (khử trùng lặp & kiểm tra hạn nộp)."""
    quiz = db.session.get(Quiz, quiz_id)
    if not quiz:
        return None, "NOT_FOUND", "Không tìm thấy bài kiểm tra", 404

    if not is_enrolled_learner(user, quiz.course_id):
        return None, "FORBIDDEN", "Bạn chưa đăng ký khóa học này", 403

    raw_answers = data.get("answers")
    if not isinstance(raw_answers, list):
        return (
            None,
            "BAD_REQUEST",
            "Trường answers là bắt buộc và phải là danh sách",
            400,
        )

    attempt = None
    if "attempt_id" in data and data.get("attempt_id") is not None:
        aid, a_err = _parse_int(data.get("attempt_id"), "attempt_id")
        if a_err:
            return None, "BAD_REQUEST", a_err, 400
        attempt = QuizAttempt.query.filter_by(id=aid, quiz_id=quiz.id).first()
        if not attempt:
            return None, "NOT_FOUND", "Không tìm thấy lượt làm bài", 404
        if attempt.user_id != user.id:
            return (
                None,
                "FORBIDDEN",
                "Bạn không có quyền nộp lượt làm bài này",
                403,
            )
        if attempt.status != "in_progress":
            return (
                None,
                "ALREADY_SUBMITTED",
                "Lượt làm bài này đã được nộp trước đó",
                409,
            )
    else:
        attempt = (
            QuizAttempt.query.filter_by(
                quiz_id=quiz.id, user_id=user.id, status="in_progress"
            )
            .order_by(QuizAttempt.id.desc())
            .first()
        )

    now = datetime.now(timezone.utc)
    due_utc = _ensure_utc(quiz.due_at) if quiz.due_at is not None else None
    if due_utc is not None and now > due_utc + timedelta(seconds=QUIZ_GRACE_SECONDS):
        if attempt is not None:
            attempt.status = "submitted"
            attempt.score = 0.0
            attempt.submitted_at = due_utc
            db.session.commit()
        return (
            None,
            "QUIZ_CLOSED",
            "Bài kiểm tra này đã quá hạn nộp",
            409,
        )

    if attempt is not None and attempt.started_at is not None:
        expires_at = _ensure_utc(attempt.started_at) + timedelta(
            minutes=quiz.duration_minutes
        )
        if due_utc is not None and due_utc < expires_at:
            expires_at = due_utc
        if now > expires_at + timedelta(seconds=QUIZ_GRACE_SECONDS):
            attempt.status = "submitted"
            attempt.score = 0.0
            attempt.submitted_at = expires_at
            db.session.commit()
            return (
                None,
                "TIME_EXPIRED",
                "Đã quá thời gian làm bài kiểm tra",
                409,
            )

    question_by_id = {q.id: q for q in quiz.questions}
    answer_map: dict[int, int] = {}

    for idx, item in enumerate(raw_answers, start=1):
        if not isinstance(item, dict):
            return (
                None,
                "BAD_REQUEST",
                f"Câu trả lời #{idx} không đúng định dạng",
                400,
            )

        qid, q_err = _parse_int(
            item.get("question_id"), f"answers[{idx}].question_id"
        )
        sel, s_err = _parse_int(
            item.get("selected_index"), f"answers[{idx}].selected_index"
        )
        if q_err or s_err:
            return None, "BAD_REQUEST", q_err or s_err, 400

        # Chỉ chấp nhận question_id thuộc đúng đề thi và ghi đè nếu gửi trùng ID
        if qid in question_by_id:
            answer_map[qid] = sel

    score = float(
        sum(
            1
            for qid, question in question_by_id.items()
            if answer_map.get(qid) == question.correct_index
        )
    )
    max_score = float(len(quiz.questions))
    normalized_answers = [
        {"question_id": qid, "selected_index": sel}
        for qid, sel in answer_map.items()
    ]

    if attempt is None:
        attempt = QuizAttempt(
            quiz_id=quiz.id,
            user_id=user.id,
            answers_json=normalized_answers,
            score=score,
            max_score=max_score,
            started_at=now,
            submitted_at=now,
            status="submitted",
        )
        db.session.add(attempt)
    else:
        attempt.answers_json = normalized_answers
        attempt.score = score
        attempt.max_score = max_score
        attempt.submitted_at = now
        attempt.status = "submitted"

    db.session.commit()

    return (
        {
            "attempt_id": attempt.id,
            "score": attempt.score,
            "max_score": attempt.max_score,
            "submitted_at": format_iso_utc(attempt.submitted_at),
        },
        None,
        None,
        201,
    )


def get_quiz_results(quiz_id: int, user):
    """Lấy lịch sử làm bài: Learner chỉ thấy của mình, Teacher/Admin thấy cả lớp."""
    quiz = db.session.get(Quiz, quiz_id)
    if not quiz:
        return None, "NOT_FOUND", "Không tìm thấy bài kiểm tra", 404

    if not can_access_course_content(user, quiz.course_id):
        return (
            None,
            "FORBIDDEN",
            "Không có quyền xem kết quả bài kiểm tra này",
            403,
        )

    query = (
        db.session.query(QuizAttempt, User.full_name)
        .join(User, User.id == QuizAttempt.user_id)
        .filter(
            QuizAttempt.quiz_id == quiz_id,
            QuizAttempt.status == "submitted",
        )
    )
    if user.role == "learner":
        query = query.filter(QuizAttempt.user_id == user.id)
    else:
        query = query.join(
            Enrollment,
            (Enrollment.course_id == quiz.course_id)
            & (Enrollment.user_id == QuizAttempt.user_id),
        )

    rows = query.order_by(
        QuizAttempt.submitted_at.desc(), QuizAttempt.id.desc()
    ).all()

    results = [
        {
            "attempt_id": attempt.id,
            "user_id": attempt.user_id,
            "student_name": full_name,
            "score": attempt.score,
            "max_score": attempt.max_score,
            "submitted_at": format_iso_utc(attempt.submitted_at),
        }
        for attempt, full_name in rows
    ]
    return results, None, None, 200


def get_quiz_attempt_detail(quiz_id: int, attempt_id: int, user):
    """Xem chi tiết đúng/sai từng câu của 1 lượt làm bài (chống IDOR)."""
    quiz = db.session.get(Quiz, quiz_id)
    if not quiz:
        return None, "NOT_FOUND", "Không tìm thấy bài kiểm tra", 404

    attempt = QuizAttempt.query.filter_by(id=attempt_id, quiz_id=quiz_id).first()
    if not attempt:
        return None, "NOT_FOUND", "Không tìm thấy lượt làm bài", 404

    if user.role == "learner":
        if (
            not is_enrolled_learner(user, quiz.course_id)
            or attempt.user_id != user.id
        ):
            return (
                None,
                "FORBIDDEN",
                "Bạn không có quyền xem chi tiết lượt làm bài này",
                403,
            )
        # Chặn xem đáp án các lượt nộp trước khi đang có 1 phiên làm lại in_progress
        if _resolve_active_attempt(quiz, user.id, datetime.now(timezone.utc)) is not None:
            return (
                None,
                "ATTEMPT_IN_PROGRESS",
                "Bạn đang trong thời gian làm lại bài kiểm tra này nên chưa thể xem đáp án các lượt nộp trước",
                409,
            )
    else:
        if not can_manage_course(user, quiz.course_id):
            return (
                None,
                "FORBIDDEN",
                "Bạn không có quyền xem chi tiết lượt làm bài này",
                403,
            )

    if attempt.status != "submitted":
        return (
            None,
            "CONFLICT",
            "Lượt làm bài chưa được nộp nên chưa thể xem đáp án",
            409,
        )

    student = db.session.get(User, attempt.user_id)
    answer_map = {
        int(a["question_id"]): int(a["selected_index"])
        for a in (attempt.answers_json or [])
        if isinstance(a, dict)
        and "question_id" in a
        and "selected_index" in a
    }

    detailed_questions = []
    for q in quiz.questions:
        selected = answer_map.get(q.id)
        detailed_questions.append(
            {
                "id": q.id,
                "question_text": q.question_text,
                "options": list(q.options_json or []),
                "selected_index": selected,
                "correct_index": q.correct_index,
                "is_correct": selected == q.correct_index,
            }
        )

    return (
        {
            "attempt_id": attempt.id,
            "quiz_id": quiz.id,
            "quiz_title": quiz.title,
            "user_id": attempt.user_id,
            "student_name": student.full_name if student else f"User #{attempt.user_id}",
            "score": attempt.score,
            "max_score": attempt.max_score,
            "submitted_at": format_iso_utc(attempt.submitted_at),
            "questions": detailed_questions,
        },
        None,
        None,
        200,
    )
