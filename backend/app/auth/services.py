"""Auth business logic – T1.3 (TV1).

Xử lý đăng ký, đăng nhập, đăng xuất theo Contract 2 & D5.
"""

import secrets

from flask import session
from werkzeug.security import check_password_hash, generate_password_hash

from app.auth.models import User
from app.core.database import db


def register_user(email: str, password: str, full_name: str):
    """Đăng ký user mới – luôn mặc định role = 'learner' (D5).

    Returns:
        (User, None) nếu thành công.
        (None, str)  nếu email đã tồn tại.
    """
    existing = User.query.filter_by(email=email).first()
    if existing:
        return None, "Email đã được sử dụng"

    user = User(
        email=email,
        password_hash=generate_password_hash(password),
        full_name=full_name,
        role="learner",  # Bỏ qua bất kỳ role nào client gửi lên (D5)
    )
    db.session.add(user)
    db.session.commit()
    return user, None


def login_user(email: str, password: str):
    """Xác thực và tạo session mới.

    Returns:
        (User, csrf_token, None) nếu thành công.
        (None, None, str)        nếu sai thông tin.
    """
    user = User.query.filter_by(email=email).first()
    if not user or not check_password_hash(user.password_hash, password):
        return None, None, "Email hoặc mật khẩu không đúng"

    # Regenerate session ID – xóa session cũ rồi tạo mới (D5)
    session.clear()
    session["user_id"] = user.id

    # Sinh CSRF token và lưu vào session
    csrf_token = secrets.token_hex(32)
    session["csrf_token"] = csrf_token

    return user, csrf_token, None


def logout_user():
    """Hủy session hiện tại."""
    session.clear()
