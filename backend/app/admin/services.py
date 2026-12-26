"""Admin business logic – T1.5 (TV1).

Tạo/sửa/xóa khóa học, nâng quyền user (kèm dọn dữ liệu mồ côi), ghi audit log.
"""

from collections import defaultdict
from datetime import timezone
import math

from sqlalchemy import func, or_

from app.admin.models import AuditLog
from app.auth.models import User
from app.auth.services import EMAIL_RE
from app.core.database import db
from app.courses.models import Course, CourseTeacher, Enrollment, EnrollmentRequest
from app.discussions.discussion_models import Discussion, DiscussionReply
from app.lectures.models import CourseMaterial, Lecture, LectureCompletion, LectureStudy
from app.quizzes.models import Quiz, QuizAttempt
from app.video_calls.video_session import VideoSession
from werkzeug.security import generate_password_hash


def _normalize_teacher_ids(teacher_ids) -> list[int]:
    """Khử trùng lặp và chỉ giữ lại integer ID hợp lệ."""
    if not isinstance(teacher_ids, list):
        return []
    cleaned = []
    for raw_id in teacher_ids:
        if isinstance(raw_id, bool):
            continue
        if isinstance(raw_id, int):
            cleaned.append(raw_id)
        elif (
            isinstance(raw_id, str)
            and raw_id.strip().isascii()
            and raw_id.strip().isdigit()
        ):
            cleaned.append(int(raw_id.strip()))
    return list(dict.fromkeys(cleaned))


def create_course(title, description, teacher_ids, admin_user):
    """Tạo khóa học mới và gán danh sách Teacher (có validate kiểu & độ dài)."""
    if not isinstance(title, str) or not title.strip():
        return None, "Tiêu đề khóa học là bắt buộc"
    clean_title = title.strip()
    if len(clean_title) > 255:
        return None, "Tiêu đề khóa học không được vượt quá 255 ký tự"

    if description is None:
        clean_desc = ""
    elif isinstance(description, str):
        clean_desc = description.strip()
    else:
        return None, "Mô tả khóa học phải là chuỗi văn bản"

    if teacher_ids is None:
        raw_teachers = []
    elif isinstance(teacher_ids, list):
        raw_teachers = teacher_ids
    else:
        return None, "teacher_ids phải là danh sách số nguyên"

    course = Course(
        title=clean_title,
        description=clean_desc,
        created_by=admin_user.id,
    )
    db.session.add(course)
    db.session.flush()  # lấy course.id

    for tid in _normalize_teacher_ids(raw_teachers):
        teacher = db.session.get(User, tid)
        if teacher and teacher.role == "teacher":
            db.session.add(CourseTeacher(course_id=course.id, user_id=tid))

    db.session.add(
        AuditLog(
            actor_id=admin_user.id,
            action="CREATE_COURSE",
            target_type="course",
            target_id=course.id,
        )
    )
    db.session.commit()

    return course, None


def update_course(
    course_id: int,
    title: str | None,
    description: str | None,
    teacher_ids,
    admin_user,
):
    """Cập nhật khóa học và phân công lại giảng viên (ghi audit log)."""
    course = db.session.get(Course, course_id)
    if not course:
        return None, "Không tìm thấy khóa học", 404

    if title is not None:
        if not isinstance(title, str) or not title.strip():
            return None, "Tiêu đề khóa học không được để trống", 400
        if len(title.strip()) > 255:
            return None, "Tiêu đề khóa học không được vượt quá 255 ký tự", 400
        course.title = title.strip()

    if description is not None:
        if not isinstance(description, str):
            return None, "Mô tả khóa học phải là chuỗi văn bản", 400
        course.description = description.strip()

    if teacher_ids is not None:
        if not isinstance(teacher_ids, list):
            return None, "teacher_ids phải là danh sách số nguyên", 400
        CourseTeacher.query.filter_by(course_id=course.id).delete(
            synchronize_session=False
        )
        for tid in _normalize_teacher_ids(teacher_ids):
            teacher = db.session.get(User, tid)
            if teacher and teacher.role == "teacher":
                db.session.add(CourseTeacher(course_id=course.id, user_id=tid))

    db.session.add(
        AuditLog(
            actor_id=admin_user.id,
            action="UPDATE_COURSE",
            target_type="course",
            target_id=course.id,
        )
    )
    db.session.commit()
    return course, None, 200


def delete_course(course_id: int, admin_user):
    """Xóa khóa học, ghi audit log và dọn sạch file PDF / ảnh mồ côi trên đĩa."""
    course = db.session.get(Course, course_id)
    if not course:
        return False, "Không tìm thấy khóa học", 404

    from app.lectures.services import (
        cleanup_unreferenced_images,
        cleanup_unreferenced_pdfs,
        extract_local_image_filenames,
        extract_local_pdf_filename,
    )

    material_files: set[str] = set()
    for (file_url,) in (
        db.session.query(CourseMaterial.file_url)
        .filter_by(course_id=course_id)
        .all()
    ):
        fname = extract_local_pdf_filename(file_url)
        if fname:
            material_files.add(fname)

    image_files: set[str] = set()
    for (body,) in (
        db.session.query(Lecture.body).filter_by(course_id=course_id).all()
    ):
        image_files.update(extract_local_image_filenames(body))

    db.session.delete(course)
    db.session.add(
        AuditLog(
            actor_id=admin_user.id,
            action="DELETE_COURSE",
            target_type="course",
            target_id=course_id,
        )
    )
    db.session.commit()

    cleanup_unreferenced_pdfs(material_files)
    cleanup_unreferenced_images(image_files)
    return True, None, 200


def update_user_role(user_id: int, new_role, admin_user):
    """Thay đổi role của user (chỉ 'teacher' hoặc 'learner'), chặn hạ quyền Admin."""
    user = db.session.get(User, user_id)
    if not user:
        return None, "NOT_FOUND", "Không tìm thấy người dùng", 404

    if not isinstance(new_role, str) or new_role not in ("teacher", "learner"):
        return (
            None,
            "BAD_REQUEST",
            "Role không hợp lệ. Chỉ chấp nhận 'teacher' hoặc 'learner'",
            400,
        )

    if user.id == admin_user.id or user.role == "admin":
        return (
            None,
            "FORBIDDEN",
            "Không thể thay đổi hoặc hạ quyền của tài khoản Quản trị viên",
            403,
        )

    old_role = user.role
    if old_role == new_role:
        return user, None, None, 200

    # Dọn dữ liệu phân công/ghi danh mồ côi khi chuyển đổi vai trò
    if old_role == "teacher" and new_role == "learner":
        CourseTeacher.query.filter_by(user_id=user.id).delete(
            synchronize_session=False
        )
    elif old_role == "learner" and new_role == "teacher":
        Enrollment.query.filter_by(user_id=user.id).delete(
            synchronize_session=False
        )
        EnrollmentRequest.query.filter_by(user_id=user.id).delete(
            synchronize_session=False
        )
        QuizAttempt.query.filter_by(
            user_id=user.id, status="in_progress"
        ).delete(synchronize_session=False)

    user.role = new_role

    db.session.add(
        AuditLog(
            actor_id=admin_user.id,
            action=f"CHANGE_ROLE:{old_role}->{new_role}",
            target_type="user",
            target_id=user.id,
        )
    )
    db.session.commit()

    return user, None, None, 200


def create_user(email, password, full_name, role, admin_user):
    """Admin tạo trực tiếp tài khoản learner hoặc teacher (ghi audit log)."""
    if (
        not isinstance(email, str)
        or not isinstance(password, str)
        or not isinstance(full_name, str)
    ):
        return None, "BAD_REQUEST", "Email, mật khẩu và họ tên phải là chuỗi văn bản", 400

    normalized_email = email.strip().lower()
    clean_name = full_name.strip()
    clean_role = role.strip() if isinstance(role, str) else ""

    if not normalized_email or not password or not clean_name:
        return None, "BAD_REQUEST", "Vui lòng nhập đầy đủ email, mật khẩu và họ tên", 400
    if len(normalized_email) > 255 or not EMAIL_RE.match(normalized_email):
        return None, "BAD_REQUEST", "Địa chỉ email không đúng định dạng", 400
    if clean_role not in ("learner", "teacher"):
        return None, "BAD_REQUEST", "Vai trò chỉ chấp nhận 'learner' hoặc 'teacher'", 400
    if len(clean_name) < 2 or len(clean_name) > 255:
        return None, "BAD_REQUEST", "Họ và tên phải có độ dài từ 2 đến 255 ký tự", 400
    if len(password) < 6 or len(password) > 128:
        return None, "BAD_REQUEST", "Mật khẩu phải có độ dài từ 6 đến 128 ký tự", 400

    if User.query.filter_by(email=normalized_email).first():
        return None, "CONFLICT", "Email đã được sử dụng", 409

    user = User(
        email=normalized_email,
        password_hash=generate_password_hash(password),
        full_name=clean_name,
        role=clean_role,
        is_banned=False,
        session_version=1,
    )
    db.session.add(user)
    db.session.flush()
    db.session.add(
        AuditLog(
            actor_id=admin_user.id,
            action=f"CREATE_USER:{clean_role}",
            target_type="user",
            target_id=user.id,
        )
    )
    db.session.commit()
    return user, None, None, 201


def set_user_ban_status(user_id: int, is_banned, admin_user):
    """Cấm hoặc mở khóa tài khoản (chặn thao tác với Admin, tự thu hồi phiên khi cấm)."""
    user = db.session.get(User, user_id)
    if not user:
        return None, "NOT_FOUND", "Không tìm thấy người dùng", 404

    if not isinstance(is_banned, bool):
        return None, "BAD_REQUEST", "is_banned phải là kiểu boolean", 400

    if user.id == admin_user.id or user.role == "admin":
        return (
            None,
            "FORBIDDEN",
            "Không thể khóa tài khoản Quản trị viên",
            403,
        )

    user.is_banned = is_banned
    if is_banned:
        user.session_version = (user.session_version or 1) + 1

    db.session.add(
        AuditLog(
            actor_id=admin_user.id,
            action="BAN_USER" if is_banned else "UNBAN_USER",
            target_type="user",
            target_id=user.id,
        )
    )
    db.session.commit()
    return user, None, None, 200


def delete_user(user_id: int, admin_user):
    """Xóa vĩnh viễn tài khoản learner/teacher và dọn sạch bản ghi liên quan."""
    user = db.session.get(User, user_id)
    if not user:
        return False, "NOT_FOUND", "Không tìm thấy người dùng", 404

    if user.id == admin_user.id or user.role == "admin":
        return (
            False,
            "FORBIDDEN",
            "Không thể xóa vĩnh viễn tài khoản Quản trị viên",
            403,
        )

    CourseTeacher.query.filter_by(user_id=user.id).delete(synchronize_session=False)
    Enrollment.query.filter_by(user_id=user.id).delete(synchronize_session=False)
    EnrollmentRequest.query.filter_by(user_id=user.id).delete(synchronize_session=False)
    LectureCompletion.query.filter_by(user_id=user.id).delete(synchronize_session=False)
    LectureStudy.query.filter_by(user_id=user.id).delete(synchronize_session=False)
    QuizAttempt.query.filter_by(user_id=user.id).delete(synchronize_session=False)
    DiscussionReply.query.filter_by(author_id=user.id).delete(synchronize_session=False)
    for topic in Discussion.query.filter_by(author_id=user.id).all():
        DiscussionReply.query.filter_by(discussion_id=topic.id).delete(
            synchronize_session=False
        )
        db.session.delete(topic)
    VideoSession.query.filter_by(started_by=user.id).delete(synchronize_session=False)
    CourseMaterial.query.filter_by(uploaded_by=user.id).update(
        {"uploaded_by": None}, synchronize_session=False
    )

    db.session.delete(user)
    db.session.add(
        AuditLog(
            actor_id=admin_user.id,
            action="DELETE_USER",
            target_type="user",
            target_id=user_id,
        )
    )
    db.session.commit()
    return True, None, None, 200


def get_users(q: str | None = None, page: int | None = None, limit: int | None = None):
    """Lấy danh sách người dùng, hỗ trợ tìm kiếm & phân trang tùy chọn."""
    query = User.query
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        query = query.filter(
            or_(User.email.ilike(pattern), User.full_name.ilike(pattern))
        )
    query = query.order_by(User.id.asc())

    if page is None and limit is None:
        return [user.to_dict() for user in query.all()], None

    safe_page = max(1, page or 1)
    safe_limit = min(100, max(1, limit or 20))
    total = query.count()
    items = query.offset((safe_page - 1) * safe_limit).limit(safe_limit).all()
    pagination = {
        "page": safe_page,
        "limit": safe_limit,
        "total": total,
        "total_pages": math.ceil(total / safe_limit) if total > 0 else 1,
    }
    return [user.to_dict() for user in items], pagination


def get_audit_logs(q: str | None = None, page: int | None = None, limit: int | None = None):
    """Lấy nhật ký hệ thống mới nhất trước, hỗ trợ tìm kiếm (action, target, actor email) & phân trang."""
    query = AuditLog.query
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        query = query.outerjoin(User, User.id == AuditLog.actor_id).filter(
            or_(
                AuditLog.action.ilike(pattern),
                AuditLog.target_type.ilike(pattern),
                User.email.ilike(pattern),
            )
        )
    query = query.order_by(AuditLog.created_at.desc(), AuditLog.id.desc())

    if page is None and limit is None:
        return [log.to_dict() for log in query.all()], None

    safe_page = max(1, page or 1)
    safe_limit = min(100, max(1, limit or 20))
    total = query.count()
    items = query.offset((safe_page - 1) * safe_limit).limit(safe_limit).all()
    pagination = {
        "page": safe_page,
        "limit": safe_limit,
        "total": total,
        "total_pages": math.ceil(total / safe_limit) if total > 0 else 1,
    }
    return [log.to_dict() for log in items], pagination


def _format_utc(dt) -> str | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat()


def get_admin_overview() -> dict:
    """Tổng hợp số liệu toàn hệ thống cho trang Dashboard Quản trị viên."""
    role_counts = dict(
        db.session.query(User.role, func.count(User.id))
        .group_by(User.role)
        .all()
    )
    total_users = int(sum(role_counts.values()))
    courses = Course.query.order_by(Course.id.asc()).all()
    course_ids = [c.id for c in courses]

    teachers_map: dict[int, list[dict]] = defaultdict(list)
    if course_ids:
        for cid, uid, full_name in (
            db.session.query(CourseTeacher.course_id, User.id, User.full_name)
            .join(User, User.id == CourseTeacher.user_id)
            .filter(CourseTeacher.course_id.in_(course_ids))
            .order_by(User.id.asc())
            .all()
        ):
            teachers_map[cid].append({"id": uid, "full_name": full_name})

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
                EnrollmentRequest.course_id, func.count(EnrollmentRequest.user_id)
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
    discussion_counts = (
        dict(
            db.session.query(Discussion.course_id, func.count(Discussion.id))
            .filter(Discussion.course_id.in_(course_ids))
            .group_by(Discussion.course_id)
            .all()
        )
        if course_ids
        else {}
    )
    video_total_counts = (
        dict(
            db.session.query(VideoSession.course_id, func.count(VideoSession.id))
            .filter(VideoSession.course_id.in_(course_ids))
            .group_by(VideoSession.course_id)
            .all()
        )
        if course_ids
        else {}
    )
    video_active_counts = (
        dict(
            db.session.query(VideoSession.course_id, func.count(VideoSession.id))
            .filter(
                VideoSession.course_id.in_(course_ids),
                VideoSession.ended_at.is_(None),
            )
            .group_by(VideoSession.course_id)
            .all()
        )
        if course_ids
        else {}
    )

    courses_overview = [
        {
            "id": c.id,
            "title": c.title,
            "teachers": teachers_map.get(c.id, []),
            "student_count": int(student_counts.get(c.id, 0)),
            "pending_count": int(pending_counts.get(c.id, 0)),
            "lecture_count": int(lecture_counts.get(c.id, 0)),
            "quiz_count": int(quiz_counts.get(c.id, 0)),
            "discussion_count": int(discussion_counts.get(c.id, 0)),
            "total_video_sessions": int(video_total_counts.get(c.id, 0)),
            "active_video_sessions": int(video_active_counts.get(c.id, 0)),
        }
        for c in courses
    ]

    total_materials = int(
        db.session.query(func.count(CourseMaterial.id)).scalar() or 0
    )
    total_attempts = int(
        db.session.query(func.count(QuizAttempt.id))
        .filter(QuizAttempt.status == "submitted")
        .scalar()
        or 0
    )
    total_replies = int(
        db.session.query(func.count(DiscussionReply.id)).scalar() or 0
    )

    reply_count_subq = (
        db.select(func.count(DiscussionReply.id))
        .where(DiscussionReply.discussion_id == Discussion.id)
        .scalar_subquery()
    )
    recent_disc_rows = (
        db.session.query(Discussion, Course.title, User, reply_count_subq)
        .join(Course, Course.id == Discussion.course_id)
        .join(User, User.id == Discussion.author_id)
        .order_by(
            Discussion.is_pinned.desc(),
            Discussion.created_at.desc(),
            Discussion.id.desc(),
        )
        .limit(8)
        .all()
    )
    recent_discussions = [
        {
            "id": disc.id,
            "course_id": disc.course_id,
            "course_title": course_title,
            "title": disc.title,
            "content": disc.content,
            "is_pinned": bool(disc.is_pinned),
            "reply_count": int(r_cnt or 0),
            "created_at": _format_utc(disc.created_at),
            "author": {
                "id": author.id,
                "full_name": author.full_name,
                "role": author.role,
            },
        }
        for disc, course_title, author, r_cnt in recent_disc_rows
    ]

    recent_vs_rows = (
        db.session.query(VideoSession, Course.title, User.id, User.full_name)
        .join(Course, Course.id == VideoSession.course_id)
        .join(User, User.id == VideoSession.started_by)
        .order_by(VideoSession.started_at.desc(), VideoSession.id.desc())
        .limit(6)
        .all()
    )
    recent_video_sessions = []
    for vs, course_title, uid, full_name in recent_vs_rows:
        started = vs.started_at
        if started and started.tzinfo is None:
            started = started.replace(tzinfo=timezone.utc)
        ended = vs.ended_at
        if ended and ended.tzinfo is None:
            ended = ended.replace(tzinfo=timezone.utc)
        duration_minutes = (
            max(1, round((ended - started).total_seconds() / 60))
            if started and ended
            else None
        )
        recent_video_sessions.append(
            {
                "id": vs.id,
                "course_id": vs.course_id,
                "course_title": course_title,
                "room_name": vs.room_name,
                "started_by": {"id": uid, "full_name": full_name},
                "started_at": started.isoformat() if started else None,
                "ended_at": ended.isoformat() if ended else None,
                "duration_minutes": duration_minutes,
                "is_active": ended is None,
            }
        )

    recent_logs = [
        log.to_dict()
        for log in AuditLog.query.order_by(
            AuditLog.created_at.desc(), AuditLog.id.desc()
        )
        .limit(6)
        .all()
    ]

    return {
        "stats": {
            "total_users": total_users,
            "admin_count": int(role_counts.get("admin", 0)),
            "teacher_count": int(role_counts.get("teacher", 0)),
            "learner_count": int(role_counts.get("learner", 0)),
            "total_courses": len(courses),
            "total_enrollments": sum(student_counts.values()),
            "pending_requests": sum(pending_counts.values()),
            "total_lectures": sum(lecture_counts.values()),
            "total_materials": total_materials,
            "total_quizzes": sum(quiz_counts.values()),
            "total_attempts": total_attempts,
            "total_discussions": sum(discussion_counts.values()),
            "total_replies": total_replies,
            "total_video_sessions": sum(video_total_counts.values()),
            "active_video_sessions": sum(video_active_counts.values()),
        },
        "courses_overview": courses_overview,
        "recent_discussions": recent_discussions,
        "recent_video_sessions": recent_video_sessions,
        "recent_logs": recent_logs,
    }
