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
    normalized_email = email.strip().lower()
    clean_name = full_name.strip()
    existing = User.query.filter_by(email=normalized_email).first()
    if existing:
        return None, "Email đã được sử dụng"

    user = User(
        email=normalized_email,
        password_hash=generate_password_hash(password),
        full_name=clean_name,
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
    normalized_email = email.strip().lower()
    user = User.query.filter_by(email=normalized_email).first()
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


def update_user_profile(user: User, full_name):
    """Cập nhật tên hiển thị (bỏ qua email/role nếu client gửi kèm)."""
    if not isinstance(full_name, str):
        return None, "Họ và tên phải là chuỗi văn bản"
    clean_name = full_name.strip()
    if len(clean_name) < 2 or len(clean_name) > 255:
        return None, "Họ và tên phải có độ dài từ 2 đến 255 ký tự"

    user.full_name = clean_name
    db.session.commit()
    return user, None


def change_user_password(user: User, current_password, new_password):
    """Đổi mật khẩu: xác thực mật khẩu cũ và tái tạo session + CSRF token."""
    if not isinstance(current_password, str) or not isinstance(new_password, str):
        return None, "Mật khẩu không hợp lệ"
    if not check_password_hash(user.password_hash, current_password):
        return None, "Mật khẩu hiện tại không đúng"
    if len(new_password) < 6:
        return None, "Mật khẩu mới phải có ít nhất 6 ký tự"
    if len(new_password) > 128:
        return None, "Mật khẩu mới không được vượt quá 128 ký tự"
    if new_password == current_password:
        return None, "Mật khẩu mới phải khác mật khẩu hiện tại"

    user.password_hash = generate_password_hash(new_password)
    db.session.commit()

    # Tái tạo session & CSRF token sau khi đổi mật khẩu (D5)
    session.clear()
    session["user_id"] = user.id
    csrf_token = secrets.token_hex(32)
    session["csrf_token"] = csrf_token
    return csrf_token, None
