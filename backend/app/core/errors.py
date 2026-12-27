"""Global JSON error handlers – D8: format lỗi đồng nhất toàn hệ thống.

Response lỗi chuẩn:
    {"error": {"code": "<CODE>", "message": "<msg>", "details": {}}}
"""

from flask import jsonify
from werkzeug.exceptions import HTTPException


def register_error_handlers(app):
    """Đăng ký error handler cho các HTTP status phổ biến."""

    @app.errorhandler(400)
    def bad_request(e):
        return (
            jsonify(
                {
                    "error": {
                        "code": "BAD_REQUEST",
                        "message": getattr(e, "description", "Yêu cầu không hợp lệ"),
                        "details": {},
                    }
                }
            ),
            400,
        )

    @app.errorhandler(401)
    def unauthorized(e):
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

    @app.errorhandler(403)
    def forbidden(e):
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

    @app.errorhandler(404)
    def not_found(e):
        return (
            jsonify(
                {
                    "error": {
                        "code": "NOT_FOUND",
                        "message": "Không tìm thấy tài nguyên",
                        "details": {},
                    }
                }
            ),
            404,
        )

    @app.errorhandler(409)
    def conflict(e):
        return (
            jsonify(
                {
                    "error": {
                        "code": "CONFLICT",
                        "message": getattr(e, "description", "Xung đột dữ liệu"),
                        "details": {},
                    }
                }
            ),
            409,
        )

    @app.errorhandler(413)
    def payload_too_large(e):
        return (
            jsonify(
                {
                    "error": {
                        "code": "PAYLOAD_TOO_LARGE",
                        "message": "Dung lượng tệp tải lên vượt quá giới hạn cho phép (tối đa 25MB)",
                        "details": {},
                    }
                }
            ),
            413,
        )

    @app.errorhandler(422)
    def unprocessable(e):
        return (
            jsonify(
                {
                    "error": {
                        "code": "UNPROCESSABLE",
                        "message": getattr(
                            e, "description", "Không thể xử lý yêu cầu"
                        ),
                        "details": {},
                    }
                }
            ),
            422,
        )

    @app.errorhandler(429)
    def rate_limited(e):
        return (
            jsonify(
                {
                    "error": {
                        "code": "RATE_LIMITED",
                        "message": getattr(
                            e,
                            "description",
                            "Bạn thử quá nhiều lần, vui lòng đợi ít phút rồi thử lại",
                        ),
                        "details": {},
                    }
                }
            ),
            429,
        )

    @app.errorhandler(500)
    def internal_error(e):
        return (
            jsonify(
                {
                    "error": {
                        "code": "INTERNAL_ERROR",
                        "message": "Lỗi hệ thống",
                        "details": {},
                    }
                }
            ),
            500,
        )

    @app.errorhandler(HTTPException)
    def handle_http_exception(e):
        return (
            jsonify(
                {
                    "error": {
                        "code": e.name.upper().replace(" ", "_"),
                        "message": e.description,
                        "details": {},
                    }
                }
            ),
            e.code,
        )
