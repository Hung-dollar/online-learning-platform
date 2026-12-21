"""Admin business logic – T1.5 (TV1).

Tạo khóa học, nâng quyền user, ghi audit log theo Contract 2.
"""

from app.admin.models import AuditLog
from app.auth.models import User
from app.core.database import db
from app.courses.models import Course, CourseTeacher


def create_course(title: str, description: str, teacher_ids: list, admin_user):
    """Tạo khóa học mới và gán danh sách Teacher.

    Returns:
        Course đã tạo (đã commit).
    """
    course = Course(
        title=title,
        description=description,
        created_by=admin_user.id,
    )
    db.session.add(course)
    db.session.flush()  # lấy course.id

    # Gán teachers – chỉ gán user có role == 'teacher'
    for tid in teacher_ids:
        teacher = db.session.get(User, tid)
        if teacher and teacher.role == "teacher":
            ct = CourseTeacher(course_id=course.id, user_id=tid)
            db.session.add(ct)

    # Ghi audit log
    log = AuditLog(
        actor_id=admin_user.id,
        action="CREATE_COURSE",
        target_type="course",
        target_id=course.id,
    )
    db.session.add(log)
    db.session.commit()

    return course


def update_user_role(user_id: int, new_role: str, admin_user):
    """Thay đổi role của user (chỉ 'teacher' hoặc 'learner').

    Returns:
        (User, None) nếu thành công.
        (None, str)  nếu lỗi.
    """
    user = db.session.get(User, user_id)
    if not user:
        return None, "Không tìm thấy người dùng"

    if new_role not in ("teacher", "learner"):
        return None, "Role không hợp lệ. Chỉ chấp nhận 'teacher' hoặc 'learner'"

    old_role = user.role
    user.role = new_role

    # Ghi audit log
    log = AuditLog(
        actor_id=admin_user.id,
        action=f"CHANGE_ROLE:{old_role}->{new_role}",
        target_type="user",
        target_id=user.id,
    )
    db.session.add(log)
    db.session.commit()

    return user, None


def get_users():
    """Lấy danh sách toàn bộ người dùng, sắp xếp theo ID tăng dần."""
    users = User.query.order_by(User.id.asc()).all()
    return [user.to_dict() for user in users]


def get_audit_logs():
    """Lấy toàn bộ audit logs, mới nhất trước."""
    logs = AuditLog.query.order_by(AuditLog.created_at.desc()).all()
    return [log.to_dict() for log in logs]
