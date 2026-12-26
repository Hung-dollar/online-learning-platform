"""Image upload & serving API for rich lecture content (Markdown)."""

import re
import uuid
from pathlib import Path

from flask import Blueprint, abort, current_app, jsonify, request, send_from_directory

from app.core.security import login_required, require_role
from app.courses.services import error_response

uploads_bp = Blueprint("uploads", __name__)

MAX_IMAGE_BYTES = 5 * 1024 * 1024
SAFE_FILENAME_RE = re.compile(r"^[a-f0-9]{32}\.(png|jpg|gif|webp)$")


def _detect_image_extension(data: bytes) -> str | None:
    """Kiểm tra magic bytes thực của file để chặn file giả mạo và SVG/HTML."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if data.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if data.startswith((b"GIF87a", b"GIF89a")):
        return ".gif"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    return None


def _get_upload_dir() -> Path:
    upload_dir = Path(current_app.config["UPLOAD_DIR"])
    upload_dir.mkdir(parents=True, exist_ok=True)
    return upload_dir


@uploads_bp.route("/images", methods=["POST"])
@login_required
@require_role("teacher", "admin")
def upload_image():
    upload = request.files.get("file") or request.files.get("image")
    if upload is None or not upload.filename:
        return error_response("BAD_REQUEST", "Vui lòng chọn một tệp ảnh để tải lên", 400)

    data = upload.read(MAX_IMAGE_BYTES + 1)
    if not data:
        return error_response("BAD_REQUEST", "Tệp ảnh rỗng", 400)
    if len(data) > MAX_IMAGE_BYTES:
        return error_response(
            "BAD_REQUEST", "Dung lượng ảnh vượt quá giới hạn 5MB", 400
        )

    ext = _detect_image_extension(data)
    if not ext:
        return error_response(
            "BAD_REQUEST",
            "Định dạng ảnh không được hỗ trợ (chỉ chấp nhận PNG, JPG, GIF, WebP)",
            400,
        )

    filename = f"{uuid.uuid4().hex}{ext}"
    target = _get_upload_dir() / filename
    target.write_bytes(data)

    return (
        jsonify({"url": f"/api/uploads/images/{filename}", "filename": filename}),
        201,
    )


@uploads_bp.route("/images/<filename>", methods=["GET"])
@login_required
def serve_image(filename):
    if not SAFE_FILENAME_RE.match(filename):
        abort(404)

    upload_dir = _get_upload_dir()
    response = send_from_directory(upload_dir, filename)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "public, max-age=86400"
    return response
