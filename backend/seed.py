"""Idempotent demo seed script for E-Learning Platform.

Tạo sẵn:
  - 15 tài khoản demo (Admin, 2 Teacher, 12 Learner; mật khẩu chung: 123456)
  - 5 khóa học CNTT cơ bản, mỗi khóa gồm:
      + 2 chương, 4 bài giảng (Video + Markdown)
      + 2 bài kiểm tra (gắn chương + hạn nộp due_at)
      + 2 slide PDF thực (tải/xem trực tiếp qua /api/uploads/materials/)
      + 2 chủ đề thảo luận (1 bài ghim của GV + 1 câu hỏi có phản hồi)
  - Lượt ghi danh, yêu cầu chờ duyệt, tiến độ học và điểm thi ngẫu nhiên
    (dùng seed cố định random.Random(42) để tái lập được kết quả).

Cách chạy trong Docker:
    docker compose exec backend python seed.py
"""

import hashlib
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

from flask import current_app
from werkzeug.security import generate_password_hash

from app import create_app
from app.admin.models import AuditLog
from app.auth.models import User
from app.core.database import db
from app.courses.models import Course, CourseTeacher, Enrollment, EnrollmentRequest
from app.discussions.discussion_models import Discussion, DiscussionReply
from app.lectures.models import CourseMaterial, Lecture, LectureCompletion
from app.lectures.services import _apply_lecture_order
from app.quizzes.models import Quiz, QuizAttempt, QuizQuestion

DEMO_PASSWORD = "123456"


def _make_simple_pdf(title: str, subtitle: str, bullets: list[str]) -> bytes:
    """Sinh tệp PDF 1 trang hợp lệ (%PDF-1.4) nhẹ để demo xem/tải slide."""

    def esc(text: str) -> str:
        return (
            text.encode("ascii", "replace")
            .decode("ascii")
            .replace("\\", "\\\\")
            .replace("(", "\\(")
            .replace(")", "\\)")
        )

    lines = [
        f"BT /F1 18 Tf 50 730 Td ({esc(title)}) Tj",
        f"0 -28 Td /F1 12 Tf ({esc(subtitle)}) Tj",
        "0 -26 Td /F1 11 Tf (Key topics covered in this slide deck:) Tj",
    ]
    for b in bullets:
        lines.append(f"0 -20 Td (- {esc(b)}) Tj")
    lines.append("ET")
    stream = "\n".join(lines).encode("ascii")

    objs = [
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
        b"3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 612 792] /Contents 5 0 R >> endobj\n",
        b"4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
        f"5 0 obj << /Length {len(stream)} >> stream\n".encode("ascii")
        + stream
        + b"\nendstream endobj\n",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objs:
        offsets.append(len(out))
        out.extend(obj)
    xref_pos = len(out)
    out.extend(f"xref\n0 {len(offsets)}\n".encode("ascii"))
    out.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    out.extend(
        f"trailer << /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode(
            "ascii"
        )
    )
    return bytes(out)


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


def ensure_enrollment(course_id: int, user_id: int) -> bool:
    if not Enrollment.query.filter_by(
        course_id=course_id, user_id=user_id
    ).first():
        # Nếu đang có pending request thì gỡ ra trước khi enroll
        req = db.session.get(EnrollmentRequest, (course_id, user_id))
        if req:
            db.session.delete(req)
        db.session.add(Enrollment(course_id=course_id, user_id=user_id))
        return True
    return False


def ensure_pending_request(course_id: int, user_id: int) -> None:
    if Enrollment.query.filter_by(course_id=course_id, user_id=user_id).first():
        return
    if not db.session.get(EnrollmentRequest, (course_id, user_id)):
        db.session.add(EnrollmentRequest(course_id=course_id, user_id=user_id))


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


def ensure_material(
    course_id: int,
    title: str,
    chapter: str,
    orig_name: str,
    pdf_title: str,
    pdf_subtitle: str,
    pdf_bullets: list[str],
    uploaded_by: int,
) -> CourseMaterial:
    existing = CourseMaterial.query.filter_by(course_id=course_id, title=title).first()
    if existing:
        return existing

    # Tên file 32-hex cố định theo (course_id, orig_name) để idempotent & khớp regex SAFE_PDF_FILENAME_RE
    fname = f"{hashlib.md5(f'{course_id}:{orig_name}'.encode('utf-8')).hexdigest()}.pdf"
    mat_dir = Path(current_app.config["UPLOAD_DIR"]) / "materials"
    mat_dir.mkdir(parents=True, exist_ok=True)
    data = _make_simple_pdf(pdf_title, pdf_subtitle, pdf_bullets)
    (mat_dir / fname).write_bytes(data)

    mat = CourseMaterial(
        course_id=course_id,
        title=title,
        chapter=chapter,
        file_url=f"/api/uploads/materials/{fname}",
        file_name=orig_name,
        file_size=len(data),
        uploaded_by=uploaded_by,
    )
    db.session.add(mat)
    db.session.flush()
    return mat


def ensure_discussion(
    course_id: int,
    author_id: int,
    title: str,
    content: str,
    is_pinned: bool = False,
    reply_author_id: int | None = None,
    reply_content: str | None = None,
) -> Discussion:
    disc = Discussion.query.filter_by(course_id=course_id, title=title).first()
    if disc:
        return disc
    disc = Discussion(
        course_id=course_id,
        author_id=author_id,
        title=title,
        content=content,
        is_pinned=is_pinned,
    )
    db.session.add(disc)
    db.session.flush()
    if reply_author_id and reply_content:
        db.session.add(
            DiscussionReply(
                discussion_id=disc.id,
                author_id=reply_author_id,
                content=reply_content,
            )
        )
    return disc


def ensure_random_attempt(
    quiz: Quiz,
    user_id: int,
    rng: random.Random,
    now_utc: datetime,
    target_ratio: float,
) -> None:
    questions = (
        QuizQuestion.query.filter_by(quiz_id=quiz.id)
        .order_by(QuizQuestion.id.asc())
        .all()
    )
    if not questions:
        return

    answers = []
    score = 0.0
    for q in questions:
        if rng.random() < target_ratio:
            selected = q.correct_index
            score += 1.0
        else:
            selected = (q.correct_index + rng.randint(1, len(q.options_json) - 1)) % len(
                q.options_json
            )
        answers.append({"question_id": q.id, "selected_index": selected})

    offset_hours = rng.randint(2, 24 * 6)
    submitted_at = now_utc - timedelta(hours=offset_hours)
    started_at = submitted_at - timedelta(minutes=rng.randint(2, max(2, quiz.duration_minutes - 1)))

    db.session.add(
        QuizAttempt(
            quiz_id=quiz.id,
            user_id=user_id,
            answers_json=answers,
            score=score,
            max_score=float(len(questions)),
            started_at=started_at,
            submitted_at=submitted_at,
            status="submitted",
        )
    )


def ensure_initial_audit_logs(
    admin_id: int, teacher1_id: int, course_ids: list[int]
) -> None:
    if AuditLog.query.count() > 0:
        return
    logs = [
        AuditLog(
            actor_id=admin_id,
            action="PROMOTE_ROLE",
            target_type="user",
            target_id=teacher1_id,
        )
    ]
    for cid in course_ids:
        logs.append(
            AuditLog(
                actor_id=admin_id,
                action="CREATE_COURSE",
                target_type="course",
                target_id=cid,
            )
        )
    db.session.add_all(logs)


def build_course_catalog(now_utc: datetime) -> list[dict]:
    """Định nghĩa 5 khóa học CNTT cơ bản đầy đủ chương, bài giảng, quiz và slide PDF."""
    return [
        {
            "title": "IT4409 — Công nghệ Web và Dịch vụ Trực tuyến",
            "description": "Kiến trúc Web hiện đại với React SPA, Flask REST API, Session/CSRF, PostgreSQL và tích hợp WebRTC thời gian thực.",
            "teacher_keys": ["teacher1"],
            "lectures": [
                {
                    "title": "Bài 1: Tổng quan kiến trúc Client-Server & RESTful API",
                    "chapter": "Chương 1: Kiến trúc Web & REST API",
                    "content_type": "video",
                    "content_url": "https://www.youtube.com/watch?v=lsMQRaeKNDk",
                    "body": "## Mục tiêu bài học\n- Hiểu mô hình **Client-Server** và giao thức HTTP.\n- Thiết kế REST API chuẩn: resource naming, HTTP methods (`GET`, `POST`, `PUT`, `DELETE`) và mã trạng thái.",
                },
                {
                    "title": "Bài 2: Định dạng JSON phản hồi lỗi & phân trang API",
                    "chapter": "Chương 1: Kiến trúc Web & REST API",
                    "content_type": "article",
                    "content_url": "",
                    "body": "## Chuẩn phản hồi lỗi thống nhất\n```json\n{\n  \"error\": {\n    \"code\": \"FORBIDDEN\",\n    \"message\": \"Không có quyền truy cập\",\n    \"details\": {}\n  }\n}\n```\n- Dùng `?page=1&limit=20` để giới hạn dữ liệu trả về.",
                },
                {
                    "title": "Bài 3: Cơ chế Cookie Session và phòng chống tấn công CSRF",
                    "chapter": "Chương 2: Bảo mật & Giao diện React",
                    "content_type": "article",
                    "content_url": "",
                    "body": "### 1. Cookie HttpOnly + SameSite=Lax\nNgăn JavaScript đọc cookie phiên đăng nhập, giảm thiểu rủi ro XSS.\n\n### 2. Header X-CSRF-Token\nBắt buộc đính kèm trên các request thay đổi dữ liệu (`POST`, `PUT`, `PATCH`, `DELETE`).",
                },
                {
                    "title": "Bài 4: Xây dựng giao diện React theo kiến trúc Feature-based",
                    "chapter": "Chương 2: Bảo mật & Giao diện React",
                    "content_type": "article",
                    "content_url": "",
                    "body": "Tổ chức mã nguồn React theo từng domain nghiệp vụ (`auth`, `admin`, `courses`, `lectures`, `quizzes`) giúp nhiều thành viên phát triển song song mà không xung đột.\n\n- Tách riêng `components/`, `pages/`, `services/` cho mỗi feature.",
                },
            ],
            "quizzes": [
                {
                    "title": "Quiz Chương 1: HTTP & RESTful API",
                    "chapter": "Chương 1: Kiến trúc Web & REST API",
                    "duration_minutes": 10,
                    "due_at": now_utc + timedelta(days=6),
                    "questions": [
                        {"question_text": "Phương thức HTTP nào phù hợp nhất để xóa một tài nguyên?", "options": ["GET", "POST", "PUT", "DELETE"], "correct_index": 3},
                        {"question_text": "Mã trạng thái HTTP nào biểu thị người dùng chưa đăng nhập?", "options": ["200 OK", "401 Unauthorized", "403 Forbidden", "404 Not Found"], "correct_index": 1},
                        {"question_text": "Mã trạng thái nào thường trả về khi tạo mới tài nguyên thành công?", "options": ["200 OK", "201 Created", "204 No Content", "302 Found"], "correct_index": 1},
                    ],
                },
                {
                    "title": "Kiểm tra giữa kỳ — Bảo mật Session & REST API",
                    "chapter": "Chương 2: Bảo mật & Giao diện React",
                    "duration_minutes": 10,
                    "due_at": now_utc + timedelta(days=14),
                    "questions": [
                        {"question_text": "Thuộc tính Cookie nào ngăn không cho JavaScript phía client đọc cookie phiên đăng nhập?", "options": ["SameSite=Lax", "HttpOnly", "Path=/", "Max-Age"], "correct_index": 1},
                        {"question_text": "Header nào bắt buộc phải đính kèm khi Frontend gọi các API POST/PUT/PATCH/DELETE (ngoài login/register)?", "options": ["X-Requested-With", "Authorization", "X-CSRF-Token", "X-Session-ID"], "correct_index": 2},
                        {"question_text": "Khi Learner gọi GET /api/quizzes/<id> để làm bài, Backend cần xử lý trường nào trước khi trả JSON?", "options": ["Ẩn toàn bộ danh sách options", "Loại bỏ hoàn toàn trường correct_index", "Trả về cả đáp án đúng để FE tự chấm điểm", "Đổi duration_minutes về 0"], "correct_index": 1},
                    ],
                },
            ],
            "materials": [
                ("Slide Chương 1 — Kiến trúc Web & REST API", "Chương 1: Kiến trúc Web & REST API", "IT4409_Ch1_REST_API.pdf", "IT4409 - Web Technology", "Chapter 1: Client-Server & RESTful API", ["HTTP methods & status codes", "Resource naming conventions", "Unified JSON error format"]),
                ("Slide Chương 2 — Bảo mật Session & React", "Chương 2: Bảo mật & Giao diện React", "IT4409_Ch2_Security_React.pdf", "IT4409 - Web Technology", "Chapter 2: Session/CSRF & React", ["HttpOnly cookie & SameSite=Lax", "CSRF token verification", "Feature-based React architecture"]),
            ],
            "discussions": [
                ("Thông báo lịch kiểm tra giữa kỳ IT4409", "Các bạn hoàn thành Quiz Chương 1 trước khi làm bài kiểm tra giữa kỳ nhé. Thắc mắc có thể hỏi ngay bên dưới.", True),
                ("Khác biệt giữa 401 và 403 trong REST API?", "Em hay nhầm lúc nào trả 401 và lúc nào trả 403 ạ, thầy giải thích ngắn gọn giúp em được không?", False),
            ],
            "reply": "401 là chưa xác thực (chưa đăng nhập / hết phiên). 403 là đã đăng nhập nhưng không đủ quyền truy cập tài nguyên đó.",
        },
        {
            "title": "IT3090 — Cơ sở dữ liệu quan hệ & SQL nâng cao",
            "description": "Thiết kế lược đồ chuẩn 3NF, tối ưu truy vấn, đánh chỉ mục PostgreSQL và quản lý migration với Alembic.",
            "teacher_keys": ["teacher2"],
            "lectures": [
                {
                    "title": "Bài 1: Chuẩn hóa dữ liệu 1NF, 2NF, 3NF trong PostgreSQL",
                    "chapter": "Chương 1: Thiết kế lược đồ quan hệ",
                    "content_type": "article",
                    "content_url": "",
                    "body": "## Các dạng chuẩn cơ bản\n- **1NF:** Giá trị nguyên tố ở mỗi ô.\n- **2NF:** Loại bỏ phụ thuộc hàm một phần vào khóa chính.\n- **3NF:** Loại bỏ phụ thuộc bắc cầu.\n\nLuôn đặt khóa ngoại `ON DELETE CASCADE` khi bảng con phụ thuộc vòng đời vào bảng cha.",
                },
                {
                    "title": "Bài 2: Khóa chính, khóa ngoại và ràng buộc toàn vẹn",
                    "chapter": "Chương 1: Thiết kế lược đồ quan hệ",
                    "content_type": "article",
                    "content_url": "",
                    "body": "Sử dụng `PRIMARY KEY`, `FOREIGN KEY`, `UNIQUE` và `CHECK` để bảo vệ tính nhất quán dữ liệu ngay từ tầng CSDL thay vì chỉ kiểm tra ở ứng dụng.",
                },
                {
                    "title": "Bài 3: Đánh chỉ mục (Index) và đọc kế hoạch truy vấn EXPLAIN",
                    "chapter": "Chương 2: Tối ưu truy vấn & Transaction",
                    "content_type": "article",
                    "content_url": "",
                    "body": "## Khi nào nên tạo Index?\n- Cột thường xuất hiện trong `WHERE`, `JOIN`, `ORDER BY` (vd: `course_id`, `user_id`).\n- Dùng `EXPLAIN ANALYZE` để phát hiện **Seq Scan** trên bảng lớn.",
                },
                {
                    "title": "Bài 4: Transaction và thuộc tính ACID",
                    "chapter": "Chương 2: Tối ưu truy vấn & Transaction",
                    "content_type": "article",
                    "content_url": "",
                    "body": "- **Atomicity:** Tất cả thành công hoặc rollback toàn bộ.\n- **Consistency:** Giữ đúng mọi ràng buộc CSDL.\n- **Isolation:** Cách ly các transaction chạy đồng thời.\n- **Durability:** Dữ liệu bền vững sau khi commit.",
                },
            ],
            "quizzes": [
                {
                    "title": "Quiz Chương 1: Thiết kế lược đồ & Chuẩn hóa",
                    "chapter": "Chương 1: Thiết kế lược đồ quan hệ",
                    "duration_minutes": 8,
                    "due_at": now_utc + timedelta(days=9),
                    "questions": [
                        {"question_text": "Dạng chuẩn nào yêu cầu loại bỏ phụ thuộc bắc cầu vào khóa chính?", "options": ["1NF", "2NF", "3NF", "UNF"], "correct_index": 2},
                        {"question_text": "Mệnh đề nào tự động xóa các bản ghi con khi bản ghi cha bị xóa?", "options": ["ON DELETE RESTRICT", "ON DELETE CASCADE", "ON DELETE SET DEFAULT", "UNIQUE"], "correct_index": 1},
                        {"question_text": "Mục đích chính của ràng buộc UNIQUE là gì?", "options": ["Tăng dung lượng ổ đĩa", "Đảm bảo giá trị không trùng lặp", "Tự động sao lưu bảng", "Mã hóa dữ liệu"], "correct_index": 1},
                    ],
                },
                {
                    "title": "Quiz Chương 2: Index & ACID",
                    "chapter": "Chương 2: Tối ưu truy vấn & Transaction",
                    "duration_minutes": 10,
                    "due_at": now_utc + timedelta(days=18),
                    "questions": [
                        {"question_text": "Câu lệnh nào dùng để kiểm tra kế hoạch thực thi truy vấn trong PostgreSQL?", "options": ["DESCRIBE", "EXPLAIN ANALYZE", "SHOW TABLES", "VACUUM"], "correct_index": 1},
                        {"question_text": "Chữ A trong ACID đại diện cho thuộc tính nào?", "options": ["Availability", "Atomicity", "Authentication", "Aggregation"], "correct_index": 1},
                        {"question_text": "Tác dụng phụ thường gặp khi đánh quá nhiều Index trên một bảng là gì?", "options": ["INSERT/UPDATE chậm hơn", "SELECT không chạy được", "Mất khóa ngoại", "Không tạo được bảng"], "correct_index": 0},
                    ],
                },
            ],
            "materials": [
                ("Slide Chương 1 — Chuẩn hóa 1NF–3NF", "Chương 1: Thiết kế lược đồ quan hệ", "IT3090_Ch1_Normalization.pdf", "IT3090 - Database Systems", "Chapter 1: Relational Design & 3NF", ["Primary & foreign keys", "Functional dependencies", "Normalization 1NF -> 3NF"]),
                ("Slide Chương 2 — Index & Transaction ACID", "Chương 2: Tối ưu truy vấn & Transaction", "IT3090_Ch2_Index_ACID.pdf", "IT3090 - Database Systems", "Chapter 2: Indexing & ACID", ["B-Tree indexes", "Reading EXPLAIN ANALYZE", "Transaction isolation levels"]),
            ],
            "discussions": [
                ("Tài liệu thực hành PostgreSQL & Alembic", "Mọi người nhớ đọc Slide Chương 1 trước buổi lab và thử viết câu lệnh tạo bảng có index.", True),
                ("Khi nào nên chọn Composite Index?", "Nếu truy vấn lọc theo cả course_id và user_id thì thứ tự cột trong index có quan trọng không ạ?", False),
            ],
            "reply": "Có nhé — đặt cột có độ chọn lọc cao hoặc thường xuất hiện riêng ở bên trái của composite index.",
        },
        {
            "title": "IT4501 — Bảo mật ứng dụng Web (OWASP Top 10)",
            "description": "Phân tích lỗ hổng XSS, CSRF, Session Fixation, Broken Access Control và cách phòng chống ở tầng Backend/Frontend.",
            "teacher_keys": ["teacher1", "teacher2"],
            "lectures": [
                {
                    "title": "Bài 1: Kiểm soát truy cập theo phạm vi khóa học (RBAC + Scope)",
                    "chapter": "Chương 1: Kiểm soát truy cập",
                    "content_type": "article",
                    "content_url": "",
                    "body": "Không chỉ kiểm tra vai trò `teacher`, Backend bắt buộc kiểm tra giảng viên có thuộc bảng `course_teachers` của khóa học mục tiêu hay không (`@require_course_scope`).",
                },
                {
                    "title": "Bài 2: Phòng chống IDOR trong API REST",
                    "chapter": "Chương 1: Kiểm soát truy cập",
                    "content_type": "article",
                    "content_url": "",
                    "body": "## Quy tắc vàng chống IDOR\n- Không tin tưởng `user_id` gửi từ body client.\n- Luôn lấy định danh từ **server session** (`g.current_user.id`) và kiểm tra quyền sở hữu trước khi trả dữ liệu.",
                },
                {
                    "title": "Bài 3: Tấn công XSS và cách thoát ký tự an toàn",
                    "chapter": "Chương 2: Bảo mật Client & Xác thực",
                    "content_type": "article",
                    "content_url": "",
                    "body": "- **Stored XSS:** Mã độc lưu trong CSDL (bình luận, nội dung bài viết).\n- Khi render Markdown trên React, **không bật `rehype-raw`** để tránh thực thi `<script>`.",
                },
                {
                    "title": "Bài 4: Upload file an toàn (Magic bytes & UUID)",
                    "chapter": "Chương 2: Bảo mật Client & Xác thực",
                    "content_type": "article",
                    "content_url": "",
                    "body": "1. Giới hạn dung lượng file.\n2. Kiểm tra **magic bytes** thực (`%PDF-`, `\\x89PNG...`), không tin đuôi file.\n3. Đổi tên file sang UUID để chống Path Traversal (`../`).",
                },
            ],
            "quizzes": [
                {
                    "title": "Quiz nhanh: Kiểm soát truy cập OWASP A01",
                    "chapter": "Chương 1: Kiểm soát truy cập",
                    "duration_minutes": 5,
                    "due_at": now_utc + timedelta(days=7),
                    "questions": [
                        {"question_text": "Khi Teacher A cố gọi API sửa bài giảng thuộc khóa học do Teacher B phụ trách, HTTP Status Code đúng phải là?", "options": ["200 OK", "401 Unauthorized", "403 Forbidden", "404 Not Found"], "correct_index": 2},
                        {"question_text": "Vai trò mặc định khi người dùng tự đăng ký qua POST /api/auth/register là gì?", "options": ["learner", "teacher", "admin", "guest"], "correct_index": 0},
                    ],
                },
                {
                    "title": "Quiz Chương 2: XSS & Upload an toàn",
                    "chapter": "Chương 2: Bảo mật Client & Xác thực",
                    "duration_minutes": 8,
                    "due_at": now_utc + timedelta(days=16),
                    "questions": [
                        {"question_text": "Định dạng ảnh nào nên bị chặn khi upload tự do vì có thể nhúng mã JavaScript?", "options": ["PNG", "JPEG", "SVG", "WebP"], "correct_index": 2},
                        {"question_text": "Cách tốt nhất để tránh lỗi Path Traversal khi lưu file người dùng tải lên là?", "options": ["Dùng nguyên tên file gốc", "Đổi tên sang UUID ngẫu nhiên", "Chỉ xóa dấu cách", "Lưu thẳng vào thư mục root"], "correct_index": 1},
                        {"question_text": "Header nào giúp trình duyệt không tự suy đoán MIME type của file tải về?", "options": ["X-Content-Type-Options: nosniff", "Access-Control-Allow-Origin", "Accept-Language", "Cache-Control"], "correct_index": 0},
                    ],
                },
            ],
            "materials": [
                ("Slide Chương 1 — Broken Access Control & IDOR", "Chương 1: Kiểm soát truy cập", "IT4501_Ch1_RBAC_OWASP.pdf", "IT4501 - Web Security", "Chapter 1: Access Control & IDOR", ["RBAC vs Course Scope", "Preventing IDOR attacks", "Least privilege principle"]),
                ("Slide Chương 2 — XSS & Secure File Upload", "Chương 2: Bảo mật Client & Xác thực", "IT4501_Ch2_XSS_Upload.pdf", "IT4501 - Web Security", "Chapter 2: XSS & File Upload Security", ["Stored & reflected XSS", "Magic bytes verification", "UUID storage & nosniff"]),
            ],
            "discussions": [
                ("Lưu ý bảo mật khi làm bài tập lớn", "Không commit file .env hay secret key lên GitHub. Mọi endpoint ghi dữ liệu cần CSRF token.", True),
                ("Kiểm tra đuôi .pdf đã đủ an toàn chưa?", "Nếu chỉ check filename.endswith('.pdf') thì có dễ bị bypass không ạ?", False),
            ],
            "reply": "Rất dễ bị bypass — kẻ tấn công chỉ cần đổi tên file độc thành .pdf. Nên kiểm tra cả magic bytes `%PDF-` và gắn header `nosniff`.",
        },
        {
            "title": "IT3011 — Cấu trúc dữ liệu và Giải thuật",
            "description": "Mảng, danh sách liên kết, ngăn xếp, hàng đợi, cây nhị phân tìm kiếm, đệ quy và đánh giá độ phức tạp Big-O.",
            "teacher_keys": ["teacher1"],
            "lectures": [
                {
                    "title": "Bài 1: Đánh giá độ phức tạp thời gian & ký hiệu Big-O",
                    "chapter": "Chương 1: Phân tích thuật toán & Tuyến tính",
                    "content_type": "article",
                    "content_url": "",
                    "body": "## Thứ tự tăng trưởng phổ biến\n`O(1) < O(log n) < O(n) < O(n log n) < O(n^2)`\n\nLuôn đánh giá trường hợp xấu nhất (worst-case) khi chọn cấu trúc dữ liệu.",
                },
                {
                    "title": "Bài 2: Ngăn xếp (Stack) và Hàng đợi (Queue)",
                    "chapter": "Chương 1: Phân tích thuật toán & Tuyến tính",
                    "content_type": "article",
                    "content_url": "",
                    "body": "- **Stack (LIFO):** Undo/Redo, duyệt DFS, kiểm tra dấu ngoặc hợp lệ.\n- **Queue (FIFO):** Lập lịch tiến trình, duyệt BFS.",
                },
                {
                    "title": "Bài 3: Thuật toán sắp xếp nhanh (Quick Sort & Merge Sort)",
                    "chapter": "Chương 2: Sắp xếp & Tìm kiếm",
                    "content_type": "video",
                    "content_url": "https://www.youtube.com/watch?v=Hoixgm4-P4M",
                    "body": "So sánh độ phức tạp trung bình, bộ nhớ phụ và tính ổn định (stability) giữa Quick Sort và Merge Sort.",
                },
                {
                    "title": "Bài 4: Tìm kiếm nhị phân (Binary Search)",
                    "chapter": "Chương 2: Sắp xếp & Tìm kiếm",
                    "content_type": "article",
                    "content_url": "",
                    "body": "Chỉ áp dụng trên mảng **đã sắp xếp**, giảm độ phức tạp tìm kiếm từ `O(n)` xuống `O(log n)`.",
                },
            ],
            "quizzes": [
                {
                    "title": "Quiz Chương 1: Big-O, Stack & Queue",
                    "chapter": "Chương 1: Phân tích thuật toán & Tuyến tính",
                    "duration_minutes": 8,
                    "due_at": now_utc + timedelta(days=5),
                    "questions": [
                        {"question_text": "Cấu trúc dữ liệu nào hoạt động theo nguyên tắc LIFO (vào sau ra trước)?", "options": ["Queue", "Stack", "Array", "Graph"], "correct_index": 1},
                        {"question_text": "Độ phức tạp thời gian của truy cập phần tử mảng theo chỉ số là?", "options": ["O(1)", "O(log n)", "O(n)", "O(n^2)"], "correct_index": 0},
                        {"question_text": "Thuật toán duyệt đồ thị nào sử dụng Hàng đợi (Queue)?", "options": ["DFS", "BFS", "Quick Sort", "Binary Search"], "correct_index": 1},
                    ],
                },
                {
                    "title": "Quiz Chương 2: Sắp xếp & Tìm kiếm",
                    "chapter": "Chương 2: Sắp xếp & Tìm kiếm",
                    "duration_minutes": 10,
                    "due_at": now_utc + timedelta(days=12),
                    "questions": [
                        {"question_text": "Điều kiện bắt buộc để áp dụng tìm kiếm nhị phân là gì?", "options": ["Mảng không có số âm", "Mảng đã được sắp xếp", "Mảng có độ dài chẵn", "Mảng chứa số nguyên tố"], "correct_index": 1},
                        {"question_text": "Độ phức tạp thời gian trung bình của Merge Sort là?", "options": ["O(n)", "O(n log n)", "O(n^2)", "O(log n)"], "correct_index": 1},
                        {"question_text": "Tìm kiếm nhị phân trên 1024 phần tử đã sắp xếp cần tối đa khoảng bao nhiêu bước so sánh?", "options": ["10", "50", "512", "1024"], "correct_index": 0},
                    ],
                },
            ],
            "materials": [
                ("Slide Chương 1 — Big-O, Stack & Queue", "Chương 1: Phân tích thuật toán & Tuyến tính", "IT3011_Ch1_BigO_Linear.pdf", "IT3011 - Data Structures", "Chapter 1: Big-O & Linear Structures", ["Asymptotic notation", "Stack (LIFO) applications", "Queue (FIFO) & BFS"]),
                ("Slide Chương 2 — Sorting & Binary Search", "Chương 2: Sắp xếp & Tìm kiếm", "IT3011_Ch2_Sorting_Search.pdf", "IT3011 - Data Structures", "Chapter 2: Sorting & Searching", ["Merge Sort & Quick Sort", "Binary search invariant", "Stability & space tradeoffs"]),
            ],
            "discussions": [
                ("Hướng dẫn ôn tập phần Big-O", "Tập trung vào cách đếm số vòng lặp lồng nhau và bài toán chia đôi không gian tìm kiếm.", True),
            ],
            "reply": None,
        },
        {
            "title": "IT3080 — Mạng máy tính và Truyền thông",
            "description": "Mô hình OSI & TCP/IP, địa chỉ IPv4/Subnetting, giao thức TCP/UDP, DNS và quy trình bắt tay 3 bước.",
            "teacher_keys": ["teacher2"],
            "lectures": [
                {
                    "title": "Bài 1: Mô hình OSI 7 tầng và bộ giao thức TCP/IP",
                    "chapter": "Chương 1: Mô hình mạng & Tầng ứng dụng",
                    "content_type": "article",
                    "content_url": "",
                    "body": "So sánh 7 tầng OSI (`Physical → Application`) với 4 tầng TCP/IP thực tế và quá trình đóng gói dữ liệu (**Encapsulation**).",
                },
                {
                    "title": "Bài 2: Giao thức DNS và HTTP/HTTPS",
                    "chapter": "Chương 1: Mô hình mạng & Tầng ứng dụng",
                    "content_type": "article",
                    "content_url": "",
                    "body": "- **DNS (port 53):** Phân giải tên miền thành địa chỉ IP.\n- **HTTP (80) / HTTPS (443):** Giao thức truyền tải siêu văn bản, HTTPS mã hóa qua TLS.",
                },
                {
                    "title": "Bài 3: So sánh TCP và UDP, bắt tay 3 bước",
                    "chapter": "Chương 2: Tầng giao vận & Mạng",
                    "content_type": "article",
                    "content_url": "",
                    "body": "### TCP 3-Way Handshake\n`SYN` → `SYN-ACK` → `ACK`\n\nTCP đảm bảo tin cậy, đúng thứ tự; UDP nhẹ hơn, phù hợp video call (WebRTC) và DNS.",
                },
                {
                    "title": "Bài 4: Địa chỉ IPv4 và chia mạng con (Subnetting)",
                    "chapter": "Chương 2: Tầng giao vận & Mạng",
                    "content_type": "article",
                    "content_url": "",
                    "body": "Ví dụ mạng `/24` (`255.255.255.0`) có `2^8 - 2 = 254` địa chỉ host khả dụng (trừ địa chỉ mạng và broadcast).",
                },
            ],
            "quizzes": [
                {
                    "title": "Quiz Chương 1: OSI & DNS/HTTP",
                    "chapter": "Chương 1: Mô hình mạng & Tầng ứng dụng",
                    "duration_minutes": 8,
                    "due_at": now_utc + timedelta(days=10),
                    "questions": [
                        {"question_text": "Giao thức HTTPS mặc định hoạt động ở cổng (port) nào?", "options": ["80", "53", "443", "22"], "correct_index": 2},
                        {"question_text": "Chức năng chính của DNS là gì?", "options": ["Mã hóa mật khẩu", "Phân giải tên miền sang địa chỉ IP", "Cấp phát chứng chỉ SSL", "Định tuyến gói tin VLAN"], "correct_index": 1},
                        {"question_text": "Tầng nào của mô hình OSI chịu trách nhiệm định tuyến IP?", "options": ["Application", "Transport", "Network", "Data Link"], "correct_index": 2},
                    ],
                },
                {
                    "title": "Quiz Chương 2: TCP/UDP & IPv4",
                    "chapter": "Chương 2: Tầng giao vận & Mạng",
                    "duration_minutes": 10,
                    "due_at": now_utc + timedelta(days=21),
                    "questions": [
                        {"question_text": "Thứ tự đúng của bắt tay 3 bước TCP là?", "options": ["ACK -> SYN -> FIN", "SYN -> SYN-ACK -> ACK", "SYN -> ACK -> SYN-ACK", "FIN -> ACK -> SYN"], "correct_index": 1},
                        {"question_text": "Một mạng IPv4 /24 có bao nhiêu địa chỉ host sử dụng được?", "options": ["256", "254", "128", "512"], "correct_index": 1},
                        {"question_text": "Ứng dụng gọi video thời gian thực thường ưu tiên giao thức tầng giao vận nào?", "options": ["TCP", "UDP", "SMTP", "FTP"], "correct_index": 1},
                    ],
                },
            ],
            "materials": [
                ("Slide Chương 1 — Mô hình OSI & TCP/IP", "Chương 1: Mô hình mạng & Tầng ứng dụng", "IT3080_Ch1_OSI_TCPIP.pdf", "IT3080 - Computer Networks", "Chapter 1: OSI & TCP/IP", ["7-layer OSI model", "DNS resolution flow", "HTTP vs HTTPS"]),
                ("Slide Chương 2 — TCP/UDP & Subnetting", "Chương 2: Tầng giao vận & Mạng", "IT3080_Ch2_TCP_Subnet.pdf", "IT3080 - Computer Networks", "Chapter 2: Transport & IPv4", ["TCP 3-way handshake", "UDP for realtime media", "IPv4 CIDR subnetting"]),
            ],
            "discussions": [
                ("Tổng hợp port cần nhớ cho môn Mạng máy tính", "HTTP (80), HTTPS (443), DNS (53), SSH (22), PostgreSQL (5432).", True),
            ],
            "reply": None,
        },
    ]


def seed_database() -> None:
    rng = random.Random(42)
    now_utc = datetime.now(timezone.utc)

    # 1. Users (1 admin, 2 teacher, 12 learner)
    admin = get_or_create_user("admin@hust.edu.vn", "Admin User", "admin")
    teachers = {
        "teacher1": get_or_create_user("teacher1@hust.edu.vn", "Teacher 01", "teacher"),
        "teacher2": get_or_create_user("teacher2@hust.edu.vn", "Teacher 02", "teacher"),
    }
    learners: list[User] = []
    for i in range(1, 13):
        learners.append(
            get_or_create_user(
                f"learner{i}@hust.edu.vn",
                f"Learner {i:02d}",
                "learner",
            )
        )

    # 2. Seed 5 IT courses with chapters, lectures, quizzes, PDF slides & discussions
    catalog = build_course_catalog(now_utc)
    seeded_courses: list[tuple[Course, list[User], list[Lecture], list[Quiz]]] = []
    for item in catalog:
        course = get_or_create_course(item["title"], item["description"], admin.id)
        assigned_teachers = [teachers[k] for k in item["teacher_keys"]]
        for t in assigned_teachers:
            ensure_course_teacher(course.id, t.id)

        lectures = []
        for idx, l_data in enumerate(item["lectures"], start=1):
            lectures.append(
                ensure_lecture(
                    course.id,
                    l_data["title"],
                    l_data["content_type"],
                    l_data["content_url"],
                    l_data["body"],
                    idx,
                    chapter=l_data["chapter"],
                )
            )
        _apply_lecture_order(course.id, None, None)

        quizzes = []
        for q_data in item["quizzes"]:
            quizzes.append(
                ensure_quiz(
                    course.id,
                    q_data["title"],
                    q_data["duration_minutes"],
                    q_data["questions"],
                    chapter=q_data["chapter"],
                    due_at=q_data["due_at"],
                )
            )

        for m_title, m_ch, m_orig, m_pt, m_ps, m_bullets in item["materials"]:
            ensure_material(
                course.id,
                m_title,
                m_ch,
                m_orig,
                m_pt,
                m_ps,
                m_bullets,
                uploaded_by=assigned_teachers[0].id,
            )

        for idx, (d_title, d_body, is_pin) in enumerate(item["discussions"]):
            author_id = assigned_teachers[0].id if is_pin else learners[0].id
            reply_author = assigned_teachers[0].id if (not is_pin and item["reply"]) else None
            reply_text = item["reply"] if (not is_pin and item["reply"]) else None
            ensure_discussion(
                course.id,
                author_id,
                d_title,
                d_body,
                is_pinned=is_pin,
                reply_author_id=reply_author,
                reply_content=reply_text,
            )

        seeded_courses.append((course, assigned_teachers, lectures, quizzes))

    # 3. Enrollments & pending requests (deterministic)
    # Giữ learner1 vào khóa 1 & 3, learner2 vào khóa 1 và CHƯA vào khóa 2 để test xin vào lớp.
    c1, c2, c3, c4, c5 = [entry[0] for entry in seeded_courses]
    newly_enrolled_pairs: set[tuple[int, int]] = set()
    for cid, uid in [
        (c1.id, learners[0].id),
        (c3.id, learners[0].id),
        (c4.id, learners[0].id),
        (c1.id, learners[1].id),
        (c5.id, learners[1].id),
    ]:
        if ensure_enrollment(cid, uid):
            newly_enrolled_pairs.add((cid, uid))

    for learner in learners[2:]:
        # Mỗi học viên mới tham gia ngẫu nhiên 2–4 khóa
        chosen = rng.sample(seeded_courses, k=rng.randint(2, 4))
        chosen_ids = {entry[0].id for entry in chosen}
        for course, _, _, _ in chosen:
            if ensure_enrollment(course.id, learner.id):
                newly_enrolled_pairs.add((course.id, learner.id))
        # Khoảng 1 khóa chưa vào sẽ gửi yêu cầu chờ duyệt
        remaining = [entry[0] for entry in seeded_courses if entry[0].id not in chosen_ids]
        if remaining and rng.random() < 0.45:
            ensure_pending_request(remaining[0].id, learner.id)

    db.session.flush()

    # 4. Random lecture completions & quiz attempts (idempotent: chỉ tạo cho enrollment mới)
    for course, _, lectures, quizzes in seeded_courses:
        enrolled_ids = [
            row[0]
            for row in db.session.query(Enrollment.user_id)
            .filter_by(course_id=course.id)
            .order_by(Enrollment.user_id.asc())
            .all()
        ]
        for uid in enrolled_ids:
            if (course.id, uid) not in newly_enrolled_pairs:
                continue
            # Tiến độ học bài giảng ngẫu nhiên (0% -> 100%)
            if lectures:
                done_count = rng.randint(0, len(lectures))
                for lec in lectures[:done_count]:
                    db.session.add(LectureCompletion(user_id=uid, lecture_id=lec.id))

            # Điểm kiểm tra ngẫu nhiên (0–2 lượt nộp/quiz)
            skill = rng.uniform(0.35, 0.98)
            for quiz in quizzes:
                attempt_count = rng.choices([0, 1, 2], weights=[0.2, 0.55, 0.25])[0]
                for att_idx in range(attempt_count):
                    # Lần 2 thường có xác suất điểm cao hơn lần 1
                    ratio = min(1.0, skill + att_idx * 0.12)
                    ensure_random_attempt(quiz, uid, rng, now_utc, ratio)

    # 5. Audit logs
    ensure_initial_audit_logs(
        admin.id, teachers["teacher1"].id, [entry[0].id for entry in seeded_courses]
    )

    db.session.commit()

    print("\n=== SEED DU LIEU THANH CONG ===")
    print(f"Users          : {User.query.count()}")
    print(f"Courses        : {Course.query.count()}")
    print(f"Lectures       : {Lecture.query.count()}")
    print(f"Quizzes        : {Quiz.query.count()}")
    print(f"Materials (PDF): {CourseMaterial.query.count()}")
    print(f"Enrollments    : {Enrollment.query.count()}")
    print(f"Pending Reqs   : {EnrollmentRequest.query.count()}")
    print(f"Completions    : {LectureCompletion.query.count()}")
    print(f"Quiz Attempts  : {QuizAttempt.query.count()}")
    print(f"Discussions    : {Discussion.query.count()}")
    print("\nTai khoan demo (mat khau chung: 123456):")
    for u in User.query.order_by(User.id.asc()).all():
        print(f"  - [{u.role:7s}] id={u.id:2d} | {u.email:22s} | {u.full_name}")


if __name__ == "__main__":
    app = create_app()
    with app.app_context():
        seed_database()
