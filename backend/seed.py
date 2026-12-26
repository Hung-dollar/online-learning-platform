"""Idempotent demo seed script for E-Learning Platform (TV2).

Tạo sẵn 5 tài khoản demo (Admin, 2 Teacher, 2 Learner), 3 khóa học mẫu,
bài giảng, bài kiểm tra, lượt ghi danh và audit logs để cả nhóm chạy & test ngay.

Cách chạy trong Docker:
    docker compose exec backend python seed.py
"""

from datetime import datetime, timedelta, timezone

from werkzeug.security import generate_password_hash

from app import create_app
from app.admin.models import AuditLog
from app.auth.models import User
from app.core.database import db
from app.courses.models import Course, CourseTeacher, Enrollment
from app.lectures.models import Lecture
from app.quizzes.models import Quiz, QuizAttempt, QuizQuestion

DEMO_PASSWORD = "123456"


def get_or_create_user(email: str, full_name: str, role: str) -> User:
    user = User.query.filter_by(email=email).first()
    if user:
        if user.full_name != full_name:
            user.full_name = full_name
            db.session.flush()
        return user
    user = User(
        email=email,
        password_hash=generate_password_hash(DEMO_PASSWORD),
        full_name=full_name,
        role=role,
    )
    db.session.add(user)
    db.session.flush()
    return user


def get_or_create_course(title: str, description: str, created_by: int) -> Course:
    course = Course.query.filter_by(title=title).first()
    if course:
        return course
    course = Course(
        title=title,
        description=description,
        created_by=created_by,
    )
    db.session.add(course)
    db.session.flush()
    return course


def ensure_course_teacher(course_id: int, user_id: int) -> None:
    if not CourseTeacher.query.filter_by(
        course_id=course_id, user_id=user_id
    ).first():
        db.session.add(CourseTeacher(course_id=course_id, user_id=user_id))


def ensure_enrollment(course_id: int, user_id: int) -> None:
    if not Enrollment.query.filter_by(
        course_id=course_id, user_id=user_id
    ).first():
        db.session.add(Enrollment(course_id=course_id, user_id=user_id))


def ensure_lecture(
    course_id: int,
    title: str,
    content_type: str,
    content_url: str,
    body: str,
    order_index: int,
    chapter: str = "",
) -> Lecture:
    lecture = Lecture.query.filter_by(course_id=course_id, title=title).first()
    if lecture:
        if not lecture.chapter and chapter:
            lecture.chapter = chapter
            db.session.flush()
        return lecture
    lecture = Lecture(
        course_id=course_id,
        title=title,
        chapter=chapter,
        content_type=content_type,
        content_url=content_url,
        body=body,
        order_index=order_index,
    )
    db.session.add(lecture)
    db.session.flush()
    return lecture


def ensure_quiz(
    course_id: int,
    title: str,
    duration_minutes: int,
    questions: list[dict],
    chapter: str = "",
    due_at: datetime | None = None,
) -> Quiz:
    quiz = Quiz.query.filter_by(course_id=course_id, title=title).first()
    if quiz:
        changed = False
        if not quiz.chapter and chapter:
            quiz.chapter = chapter
            changed = True
        if quiz.due_at is None and due_at is not None:
            quiz.due_at = due_at
            changed = True
        if changed:
            db.session.flush()
        return quiz
    quiz = Quiz(
        course_id=course_id,
        title=title,
        chapter=chapter,
        duration_minutes=duration_minutes,
        due_at=due_at,
    )
    db.session.add(quiz)
    db.session.flush()

    for q in questions:
        db.session.add(
            QuizQuestion(
                quiz_id=quiz.id,
                question_text=q["question_text"],
                options_json=q["options"],
                correct_index=q["correct_index"],
            )
        )
    db.session.flush()
    return quiz


def ensure_sample_attempt(quiz: Quiz, user_id: int) -> None:
    if QuizAttempt.query.filter_by(quiz_id=quiz.id, user_id=user_id).first():
        return
    questions = QuizQuestion.query.filter_by(quiz_id=quiz.id).order_by(QuizQuestion.id.asc()).all()
    if not questions:
        return

    answers = []
    score = 0.0
    for idx, q in enumerate(questions):
        # Cho mẫu: trả lời đúng hết trừ câu cuối (2/3 điểm)
        selected = (
            q.correct_index
            if idx < len(questions) - 1
            else (q.correct_index + 1) % len(q.options_json)
        )
        if selected == q.correct_index:
            score += 1.0
        answers.append({"question_id": q.id, "selected_index": selected})

    db.session.add(
        QuizAttempt(
            quiz_id=quiz.id,
            user_id=user_id,
            answers_json=answers,
            score=score,
            max_score=float(len(questions)),
        )
    )


def ensure_initial_audit_logs(
    admin_id: int, teacher1_id: int, course1_id: int, course3_id: int
) -> None:
    if AuditLog.query.count() > 0:
        return
    db.session.add_all(
        [
            AuditLog(
                actor_id=admin_id,
                action="CHANGE_ROLE:learner->teacher",
                target_type="user",
                target_id=teacher1_id,
            ),
            AuditLog(
                actor_id=admin_id,
                action="CREATE_COURSE",
                target_type="course",
                target_id=course1_id,
            ),
            AuditLog(
                actor_id=admin_id,
                action="CREATE_COURSE",
                target_type="course",
                target_id=course3_id,
            ),
        ]
    )


def seed_database() -> None:
    # 1. Users
    admin = get_or_create_user(
        "admin@hust.edu.vn", "Admin User", "admin"
    )
    teacher1 = get_or_create_user(
        "teacher1@hust.edu.vn", "Teacher 01", "teacher"
    )
    teacher2 = get_or_create_user(
        "teacher2@hust.edu.vn", "Teacher 02", "teacher"
    )
    learner1 = get_or_create_user(
        "learner1@hust.edu.vn", "Learner 01", "learner"
    )
    learner2 = get_or_create_user(
        "learner2@hust.edu.vn", "Learner 02", "learner"
    )

    # 2. Courses
    course1 = get_or_create_course(
        "IT4409 — Công nghệ Web và Dịch vụ Trực tuyến",
        "Kiến trúc Web hiện đại với React SPA, Flask REST API, Session/CSRF, PostgreSQL và tích hợp WebRTC thời gian thực.",
        admin.id,
    )
    course2 = get_or_create_course(
        "IT3090 — Cơ sở dữ liệu quan hệ & SQL nâng cao",
        "Thiết kế lược đồ chuẩn 3NF, tối ưu truy vấn, đánh chỉ mục PostgreSQL và quản lý migration với Alembic.",
        admin.id,
    )
    course3 = get_or_create_course(
        "IT4501 — Bảo mật ứng dụng Web (OWASP Top 10)",
        "Phân tích lỗ hổng XSS, CSRF, Session Fixation, Broken Access Control và cách phòng chống ở tầng Backend/Frontend.",
        admin.id,
    )

    # 3. Course teachers
    ensure_course_teacher(course1.id, teacher1.id)
    ensure_course_teacher(course2.id, teacher2.id)
    ensure_course_teacher(course3.id, teacher1.id)
    ensure_course_teacher(course3.id, teacher2.id)

    # 4. Enrollments (Course 2 cố tình để trống để learner test nút Enroll)
    ensure_enrollment(course1.id, learner1.id)
    ensure_enrollment(course1.id, learner2.id)
    ensure_enrollment(course3.id, learner1.id)

    # 5. Lectures
    ensure_lecture(
        course1.id,
        "Bài 1: Tổng quan kiến trúc Client-Server & RESTful API",
        "video",
        "https://www.youtube.com/watch?v=lsMQRaeKNDk",
        "Video giới thiệu nguyên lý thiết kế REST API chuẩn mực: Resource naming, HTTP Methods, Status Codes và định dạng JSON phản hồi lỗi thống nhất.",
        1,
        chapter="Chương 1: Kiến trúc Web & REST API",
    )
    ensure_lecture(
        course1.id,
        "Bài 2: Cơ chế Cookie Session và phòng chống tấn công CSRF",
        "article",
        "",
        (
            "1. Tại sao dùng Cookie HttpOnly + SameSite=Lax?\n"
            "Token lưu trong localStorage dễ bị đánh cắp qua lỗ hổng XSS. Cookie HttpOnly không cho phép JavaScript đọc trực tiếp, giảm thiểu rủi ro rò rỉ phiên đăng nhập.\n\n"
            "2. Vai trò của Header X-CSRF-Token:\n"
            "Với mọi request làm thay đổi dữ liệu (POST, PUT, PATCH, DELETE), trình duyệt tự gửi Cookie nên cần thêm CSRF token trong header để Backend đối chiếu với session.\n\n"
            "3. Tái tạo Session ID khi đăng nhập:\n"
            "Giúp ngăn chặn tấn công Session Fixation ngay khi người dùng vừa xác thực thành công."
        ),
        2,
        chapter="Chương 2: Bảo mật & Giao diện React",
    )
    ensure_lecture(
        course1.id,
        "Bài 3: Xây dựng giao diện React theo kiến trúc Feature-based",
        "article",
        "",
        (
            "Tổ chức mã nguồn React theo từng domain nghiệp vụ (auth, admin, courses, lectures, quizzes) giúp nhiều thành viên phát triển song song mà không xảy ra xung đột.\n\n"
            "Mỗi feature tự quản lý components, pages và services riêng, giao tiếp thông qua Data Contracts đã thống nhất."
        ),
        3,
        chapter="Chương 2: Bảo mật & Giao diện React",
    )
    ensure_lecture(
        course2.id,
        "Bài 1: Chuẩn hóa dữ liệu 1NF, 2NF, 3NF trong PostgreSQL",
        "article",
        "",
        "Hướng dẫn tách bảng quan hệ, đặt khóa ngoại ON DELETE CASCADE và tạo index cho các cột thường xuyên lọc như course_id và user_id.",
        1,
        chapter="Chương 1: Thiết kế lược đồ quan hệ",
    )
    ensure_lecture(
        course3.id,
        "Bài 1: Kiểm soát truy cập theo phạm vi khóa học (RBAC + Scope)",
        "article",
        "",
        "Không chỉ kiểm tra vai trò Teacher ở endpoint, Backend bắt buộc kiểm tra giảng viên có nằm trong bảng course_teachers của khóa học mục tiêu hay không (@require_course_scope).",
        1,
        chapter="Chương 1: Kiểm soát truy cập",
    )

    # 6. Quizzes & sample attempt
    now_utc = datetime.now(timezone.utc)
    quiz1 = ensure_quiz(
        course1.id,
        "Kiểm tra giữa kỳ — Bảo mật Session & REST API",
        10,
        [
            {
                "question_text": "Thuộc tính Cookie nào ngăn không cho JavaScript phía client đọc cookie phiên đăng nhập?",
                "options": ["SameSite=Lax", "HttpOnly", "Path=/", "Max-Age"],
                "correct_index": 1,
            },
            {
                "question_text": "Header nào bắt buộc phải đính kèm khi Frontend gọi các API POST/PUT/PATCH/DELETE (ngoài login/register)?",
                "options": [
                    "X-Requested-With",
                    "Authorization",
                    "X-CSRF-Token",
                    "X-Session-ID",
                ],
                "correct_index": 2,
            },
            {
                "question_text": "Khi Learner gọi GET /api/quizzes/<id> để làm bài, Backend cần xử lý trường nào trước khi trả JSON?",
                "options": [
                    "Ẩn toàn bộ danh sách options",
                    "Loại bỏ hoàn toàn trường correct_index",
                    "Trả về cả đáp án đúng để FE tự chấm điểm",
                    "Đổi duration_minutes về 0",
                ],
                "correct_index": 1,
            },
        ],
        chapter="Chương 2: Bảo mật & Giao diện React",
        due_at=now_utc + timedelta(days=14),
    )
    ensure_quiz(
        course3.id,
        "Quiz nhanh: Kiểm soát truy cập OWASP A01",
        5,
        [
            {
                "question_text": "Khi Teacher A cố gọi API sửa bài giảng thuộc khóa học do Teacher B phụ trách, HTTP Status Code đúng phải là?",
                "options": [
                    "200 OK",
                    "401 Unauthorized",
                    "403 Forbidden",
                    "404 Not Found",
                ],
                "correct_index": 2,
            },
            {
                "question_text": "Vai trò mặc định khi người dùng tự đăng ký qua POST /api/auth/register là gì?",
                "options": ["learner", "teacher", "admin", "guest"],
                "correct_index": 0,
            },
        ],
        chapter="Chương 1: Kiểm soát truy cập",
        due_at=now_utc + timedelta(days=7),
    )
    ensure_sample_attempt(quiz1, learner1.id)

    # 7. Audit logs
    ensure_initial_audit_logs(admin.id, teacher1.id, course1.id, course3.id)

    db.session.commit()

    print("\n=== SEED DU LIEU THANH CONG ===")
    print(f"Users     : {User.query.count()}")
    print(f"Courses   : {Course.query.count()}")
    print(f"Lectures  : {Lecture.query.count()}")
    print(f"Quizzes   : {Quiz.query.count()}")
    print(f"Attempts  : {QuizAttempt.query.count()}")
    print(f"AuditLogs : {AuditLog.query.count()}")
    print("\nTai khoan demo (mat khau chung: 123456):")
    for u in User.query.order_by(User.id.asc()).all():
        print(f"  - [{u.role:7s}] id={u.id} | {u.email} | {u.full_name}")


if __name__ == "__main__":
    app = create_app()
    with app.app_context():
        seed_database()
