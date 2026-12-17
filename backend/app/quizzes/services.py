"""Quizzes business logic, answer hiding & server-side grading – Contract 1 & 3 (TV2)."""

from app.auth.models import User
from app.core.database import db
from app.courses.models import Course
from app.courses.services import (
    can_access_course_content,
    can_manage_course,
    format_iso_utc,
    is_enrolled_learner,
)
from app.quizzes.models import Quiz, QuizAttempt, QuizQuestion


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


def create_quiz(course_id: int, data: dict):
    """Tạo bài kiểm tra trắc nghiệm và danh sách câu hỏi trong 1 transaction."""
    course = db.session.get(Course, course_id)
    if not course:
        return None, "NOT_FOUND", "Không tìm thấy khóa học", 404

    raw_title = data.get("title")
    if not isinstance(raw_title, str) or not raw_title.strip():
        return None, "BAD_REQUEST", "Tiêu đề bài kiểm tra là bắt buộc", 400
    title = raw_title.strip()
    if len(title) > 255:
        return (
            None,
            "BAD_REQUEST",
            "Tiêu đề bài kiểm tra không được vượt quá 255 ký tự",
            400,
        )

    raw_duration = data.get("duration_minutes", 15)
    if raw_duration is None:
        raw_duration = 15
    duration_minutes, err = _parse_int(raw_duration, "duration_minutes")
    if err or duration_minutes < 1 or duration_minutes > 300:
        return (
            None,
            "BAD_REQUEST",
            "duration_minutes phải là số nguyên từ 1 đến 300",
            400,
        )

    raw_questions = data.get("questions")
    if not isinstance(raw_questions, list) or len(raw_questions) == 0:
        return (
            None,
            "BAD_REQUEST",
            "Cần nhập ít nhất 1 câu hỏi cho bài kiểm tra",
            400,
        )

    validated_questions = []
    for idx, raw_q in enumerate(raw_questions, start=1):
        if not isinstance(raw_q, dict):
            return (
                None,
                "BAD_REQUEST",
                f"Câu hỏi #{idx} không đúng định dạng",
                400,
            )

        raw_text = raw_q.get("question_text")
        if not isinstance(raw_text, str) or not raw_text.strip():
            return (
                None,
                "BAD_REQUEST",
                f"Câu hỏi #{idx} thiếu nội dung question_text",
                400,
            )

        raw_options = raw_q.get("options")
        if not isinstance(raw_options, list) or len(raw_options) < 2:
            return (
                None,
                "BAD_REQUEST",
                f"Câu hỏi #{idx} cần ít nhất 2 phương án trả lời",
                400,
            )

        options = []
        for opt in raw_options:
            if not isinstance(opt, str) or not opt.strip():
                return (
                    None,
                    "BAD_REQUEST",
                    f"Câu hỏi #{idx} có phương án trả lời trống hoặc không hợp lệ",
                    400,
                )
            options.append(opt.strip())

        if "correct_index" not in raw_q:
            return (
                None,
                "BAD_REQUEST",
                f"Câu hỏi #{idx} thiếu correct_index",
                400,
            )
        correct_index, err = _parse_int(
            raw_q.get("correct_index"), f"questions[{idx}].correct_index"
        )
        if err or correct_index < 0 or correct_index >= len(options):
            return (
                None,
                "BAD_REQUEST",
                f"Câu hỏi #{idx} có correct_index nằm ngoài phạm vi phương án",
                400,
            )

        validated_questions.append(
            {
                "question_text": raw_text.strip(),
                "options": options,
                "correct_index": correct_index,
            }
        )

    quiz = Quiz(
        course_id=course_id,
        title=title,
        duration_minutes=duration_minutes,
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

    return quiz.to_dict(include_answers=can_manage), None, None, 200


def submit_quiz_attempt(quiz_id: int, data: dict, user):
    """Nộp bài và chấm điểm tự động phía server (khử trùng lặp question_id)."""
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

    attempt = QuizAttempt(
        quiz_id=quiz.id,
        user_id=user.id,
        answers_json=normalized_answers,
        score=score,
        max_score=max_score,
    )
    db.session.add(attempt)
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
        .filter(QuizAttempt.quiz_id == quiz_id)
    )
    if user.role == "learner":
        query = query.filter(QuizAttempt.user_id == user.id)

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
