"""Admin business logic – T1.5 (TV1).

Tạo/sửa/xóa khóa học, nâng quyền user (kèm dọn dữ liệu mồ côi), ghi audit log.
"""

import math

from sqlalchemy import or_

from app.admin.models import AuditLog
from app.auth.models import User
from app.core.database import db
from app.courses.models import Course, CourseTeacher, Enrollment, EnrollmentRequest
from app.lectures.models import CourseMaterial, Lecture
from app.quizzes.models import QuizAttempt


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
    """Lấy nhật ký hệ thống mới nhất trước, hỗ trợ tìm kiếm & phân trang tùy chọn."""
    query = AuditLog.query
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        query = query.filter(
            or_(
                AuditLog.action.ilike(pattern),
                AuditLog.target_type.ilike(pattern),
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
