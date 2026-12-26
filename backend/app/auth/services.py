"""Auth business logic – T1.3 (TV1).

Xử lý đăng ký, đăng nhập, đăng xuất, đổi mật khẩu, rate limit & thu hồi phiên.
"""

from collections import deque
import re
import secrets
import threading
import time

from flask import current_app, session
from werkzeug.security import check_password_hash, generate_password_hash

from app.auth.models import User
from app.core.database import db

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

_rate_limit_lock = threading.Lock()
_failed_logins: dict[tuple[str, str], deque[float]] = {}


def clear_login_rate_limits() -> None:
    """Xóa bộ đếm đăng nhập sai (phục vụ unit/integration test)."""
    with _rate_limit_lock:
        _failed_logins.clear()


def _get_rate_limit_config() -> tuple[int, int]:
    max_attempts = int(current_app.config.get("LOGIN_RATE_LIMIT_MAX", 10))
    window_seconds = int(current_app.config.get("LOGIN_RATE_LIMIT_WINDOW", 60))
    return max_attempts, window_seconds


def _prune_attempts(key: tuple[str, str], now: float, window_seconds: int) -> deque[float]:
    attempts = _failed_logins.get(key)
    if attempts is None:
        return deque()
    cutoff = now - window_seconds
    while attempts and attempts[0] <= cutoff:
        attempts.popleft()
    if not attempts:
        _failed_logins.pop(key, None)
        return deque()
    return attempts


def is_login_rate_limited(client_ip: str, normalized_email: str) -> bool:
    max_attempts, window_seconds = _get_rate_limit_config()
    if max_attempts <= 0 or window_seconds <= 0:
        return False
    now = time.monotonic()
    key = (client_ip or "unknown", normalized_email)
    with _rate_limit_lock:
        attempts = _prune_attempts(key, now, window_seconds)
        return len(attempts) >= max_attempts


def _record_login_failure(client_ip: str, normalized_email: str) -> None:
    max_attempts, window_seconds = _get_rate_limit_config()
    if max_attempts <= 0 or window_seconds <= 0:
        return
    now = time.monotonic()
    key = (client_ip or "unknown", normalized_email)
    with _rate_limit_lock:
        attempts = _prune_attempts(key, now, window_seconds)
        attempts.append(now)
        _failed_logins[key] = attempts


def _clear_login_failures(client_ip: str, normalized_email: str) -> None:
    key = (client_ip or "unknown", normalized_email)
    with _rate_limit_lock:
        _failed_logins.pop(key, None)


def register_user(email: str, password: str, full_name: str):
    """Đăng ký user mới – luôn mặc định role = 'learner' (D5).

    Returns:
        (User, None, None) nếu thành công.
        (None, err_code, err_msg) nếu lỗi.
    """
    if (
        not isinstance(email, str)
        or not isinstance(password, str)
        or not isinstance(full_name, str)
    ):
        return None, "BAD_REQUEST", "Email, mật khẩu và họ tên phải là chuỗi văn bản"

    normalized_email = email.strip().lower()
    clean_name = full_name.strip()

    if not normalized_email or not password or not clean_name:
        return (
            None,
            "BAD_REQUEST",
            "Email, mật khẩu và họ tên không được để trống",
        )

    if len(normalized_email) > 255 or not EMAIL_RE.match(normalized_email):
        return None, "BAD_REQUEST", "Địa chỉ email không đúng định dạng"

    # Kiểm tra trùng email trước kiểm tra độ dài mật khẩu/họ tên để giữ 409 CONFLICT
    existing = User.query.filter_by(email=normalized_email).first()
    if existing:
        return None, "CONFLICT", "Email đã được sử dụng"

    if len(clean_name) < 2 or len(clean_name) > 255:
        return (
            None,
            "BAD_REQUEST",
            "Họ và tên phải có độ dài từ 2 đến 255 ký tự",
        )

    if len(password) < 6 or len(password) > 128:
        return (
            None,
            "BAD_REQUEST",
            "Mật khẩu phải có độ dài từ 6 đến 128 ký tự",
        )

    user = User(
        email=normalized_email,
        password_hash=generate_password_hash(password),
        full_name=clean_name,
        role="learner",  # Bỏ qua bất kỳ role nào client gửi lên (D5)
        session_version=1,
    )
    db.session.add(user)
    db.session.commit()
    return user, None, None


def login_user(email: str, password: str, client_ip: str = ""):
    """Xác thực, kiểm tra rate limit và tạo session mới.

    Returns:
        (User, csrf_token, None, None) nếu thành công.
        (None, None, err_code, err_msg) nếu lỗi.
    """
    if not isinstance(email, str) or not isinstance(password, str):
        return None, None, "BAD_REQUEST", "Email và mật khẩu phải là chuỗi văn bản"

    normalized_email = email.strip().lower()
    if not normalized_email or not password:
        return None, None, "BAD_REQUEST", "Email và mật khẩu không được để trống"

    if is_login_rate_limited(client_ip, normalized_email):
        return (
            None,
            None,
            "RATE_LIMITED",
            "Bạn đăng nhập sai quá nhiều lần, vui lòng đợi ít phút rồi thử lại",
        )

    user = User.query.filter_by(email=normalized_email).first()
    if not user or not check_password_hash(user.password_hash, password):
        _record_login_failure(client_ip, normalized_email)
        return None, None, "UNAUTHORIZED", "Email hoặc mật khẩu không đúng"

    if user.is_banned:
        return (
            None,
            None,
            "ACCOUNT_BANNED",
            "Tài khoản của bạn đã bị khóa bởi quản trị viên",
        )

    _clear_login_failures(client_ip, normalized_email)

    # Regenerate session – xóa session cũ rồi tạo mới kèm session_version (D5)
    session.clear()
    session.permanent = True
    session["user_id"] = user.id
    session["session_version"] = user.session_version or 1

    csrf_token = secrets.token_hex(32)
    session["csrf_token"] = csrf_token

    return user, csrf_token, None, None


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
    """Đổi mật khẩu: xác thực mật khẩu cũ, tăng session_version để thu hồi phiên cũ."""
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
    user.session_version = (user.session_version or 1) + 1
    db.session.commit()

    # Tái tạo session & CSRF token hiện tại với session_version mới (thu hồi cookie thiết bị khác)
    session.clear()
    session.permanent = True
    session["user_id"] = user.id
    session["session_version"] = user.session_version
    csrf_token = secrets.token_hex(32)
    session["csrf_token"] = csrf_token
    return csrf_token, None
