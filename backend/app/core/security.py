"""Auth & RBAC decorators – Contract 1 (TV1 → TV2, TV3).

Exports chính cho downstream:
    @login_required          – kiểm tra session, gắn g.current_user
    @require_role(*roles)    – kiểm tra g.current_user.role ∈ roles
    @require_course_scope()  – kiểm tra Teacher thuộc khóa học (course_teachers)

g.current_user attributes:
    id: int, email: str, full_name: str, role: "learner"|"teacher"|"admin"
"""

import secrets
from functools import wraps

from flask import g, jsonify, request, session

from app.core.database import db


# ---------------------------------------------------------------------------
# CSRF helpers
# ---------------------------------------------------------------------------

def generate_csrf_token():
    """Tạo CSRF token mới, lưu vào session và trả về."""
    token = secrets.token_hex(32)
    session["csrf_token"] = token
    return token


# ---------------------------------------------------------------------------
# @login_required
# ---------------------------------------------------------------------------

def login_required(f):
    """Kiểm tra user đã đăng nhập (session), gắn g.current_user.

    - 401 nếu chưa đăng nhập hoặc session không hợp lệ.
    """

    @wraps(f)
    def decorated(*args, **kwargs):
        user_id = session.get("user_id")
        if not user_id:
            return (
                jsonify(
                    {
                        "error": {
                            "code": "UNAUTHORIZED",
                            "message": "Chưa đăng nhập",
                            "details": {},
                        }
                    }
                ),
                401,
            )

        from app.auth.models import User  # lazy import tránh circular

        user = db.session.get(User, user_id)
        if not user:
            session.clear()
            return (
                jsonify(
                    {
                        "error": {
                            "code": "UNAUTHORIZED",
                            "message": "Phiên đăng nhập không hợp lệ",
                            "details": {},
                        }
                    }
                ),
                401,
            )

        if session.get("session_version", 1) != (user.session_version or 1):
            session.clear()
            return (
                jsonify(
                    {
                        "error": {
                            "code": "UNAUTHORIZED",
                            "message": "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại",
                            "details": {},
                        }
                    }
                ),
                401,
            )

        if user.is_banned:
            session.clear()
            return (
                jsonify(
                    {
                        "error": {
                            "code": "ACCOUNT_BANNED",
                            "message": "Tài khoản của bạn đã bị khóa bởi quản trị viên",
                            "details": {},
                        }
                    }
                ),
                403,
            )

        g.current_user = user
        return f(*args, **kwargs)

    return decorated


# ---------------------------------------------------------------------------
# @require_role
# ---------------------------------------------------------------------------

def require_role(*roles):
    """Kiểm tra g.current_user.role nằm trong *roles*.

    Phải đặt SAU @login_required.
    - 403 nếu role không hợp lệ.
    """

    def decorator(f):
        @wraps(f)
        def decorated(*args, **kwargs):
            if not hasattr(g, "current_user") or g.current_user is None:
                return (
                    jsonify(
                        {
                            "error": {
                                "code": "UNAUTHORIZED",
                                "message": "Chưa đăng nhập",
                                "details": {},
                            }
                        }
                    ),
                    401,
                )
            if g.current_user.role not in roles:
                return (
                    jsonify(
                        {
                            "error": {
                                "code": "FORBIDDEN",
                                "message": "Không có quyền truy cập",
                                "details": {},
                            }
                        }
                    ),
                    403,
                )
            return f(*args, **kwargs)

        return decorated

    return decorator


# ---------------------------------------------------------------------------
# @require_course_scope
# ---------------------------------------------------------------------------

def require_course_scope(param="course_id"):
    """Kiểm tra Teacher chỉ thao tác trên khóa học được gán (course_teachers).

    Phải đặt SAU @login_required (và thường sau @require_role).
    - Admin: bypass (không kiểm tra).
    - Teacher: 403 nếu course_id không nằm trong course_teachers.
    - Learner/khác: cho qua (quyền learner kiểm tra riêng ở route).
    """

    def decorator(f):
        @wraps(f)
        def decorated(*args, **kwargs):
            if not hasattr(g, "current_user") or g.current_user is None:
                return (
                    jsonify(
                        {
                            "error": {
                                "code": "UNAUTHORIZED",
                                "message": "Chưa đăng nhập",
                                "details": {},
                            }
                        }
                    ),
                    401,
                )

            # Admin bypass
            if g.current_user.role == "admin":
                return f(*args, **kwargs)

            # Teacher scope check
            if g.current_user.role == "teacher":
                course_id = kwargs.get(param) or request.view_args.get(param)
                if not course_id:
                    return (
                        jsonify(
                            {
                                "error": {
                                    "code": "BAD_REQUEST",
                                    "message": "Thiếu course_id",
                                    "details": {},
                                }
                            }
                        ),
                        400,
                    )

                from app.courses.models import CourseTeacher  # lazy import

                assignment = CourseTeacher.query.filter_by(
                    course_id=int(course_id),
                    user_id=g.current_user.id,
                ).first()
                if not assignment:
                    return (
                        jsonify(
                            {
                                "error": {
                                    "code": "FORBIDDEN",
                                    "message": "Không có quyền truy cập khóa học này",
                                    "details": {},
                                }
                            }
                        ),
                        403,
                    )

            return f(*args, **kwargs)

        return decorated

    return decorator
