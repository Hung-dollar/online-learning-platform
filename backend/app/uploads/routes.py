"""Image & PDF material upload/serving API for rich lectures and course handouts."""

import re
import uuid
from pathlib import Path

from flask import Blueprint, abort, current_app, g, jsonify, request, send_from_directory

from app.core.security import login_required, require_role
from app.courses.services import can_access_course_content, error_response
from app.lectures.models import CourseMaterial, Lecture

uploads_bp = Blueprint("uploads", __name__)

MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_PDF_BYTES = 20 * 1024 * 1024
SAFE_FILENAME_RE = re.compile(r"^[a-f0-9]{32}\.(png|jpg|gif|webp)$")
SAFE_PDF_FILENAME_RE = re.compile(r"^[a-f0-9]{32}\.pdf$")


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


def _get_materials_dir() -> Path:
    materials_dir = _get_upload_dir() / "materials"
    materials_dir.mkdir(parents=True, exist_ok=True)
    return materials_dir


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

    image_url = f"/api/uploads/images/{filename}"
    lectures = Lecture.query.filter(Lecture.body.contains(image_url)).all()
    if lectures:
        if not any(
            can_access_course_content(g.current_user, lec.course_id)
            for lec in lectures
        ):
            return error_response(
                "FORBIDDEN", "Bạn không có quyền truy cập hình ảnh này", 403
            )
    elif g.current_user.role not in ("teacher", "admin"):
        return error_response(
            "FORBIDDEN", "Bạn không có quyền truy cập hình ảnh này", 403
        )

    upload_dir = _get_upload_dir()
    response = send_from_directory(upload_dir, filename)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "private, max-age=3600"
    return response


@uploads_bp.route("/materials", methods=["POST"])
@login_required
@require_role("teacher", "admin")
def upload_material_pdf():
    upload = request.files.get("file")
    if upload is None or not upload.filename:
        return error_response("BAD_REQUEST", "Vui lòng chọn một tệp PDF để tải lên", 400)

    data = upload.read(MAX_PDF_BYTES + 1)
    if not data:
        return error_response("BAD_REQUEST", "Tệp tài liệu rỗng", 400)
    if len(data) > MAX_PDF_BYTES:
        return error_response(
            "BAD_REQUEST", "Dung lượng tệp PDF vượt quá giới hạn 20MB", 400
        )
    if not data.startswith(b"%PDF-"):
        return error_response(
            "BAD_REQUEST",
            "Tệp không phải định dạng PDF hợp lệ (chỉ chấp nhận application/pdf)",
            400,
        )

    filename = f"{uuid.uuid4().hex}.pdf"
    target = _get_materials_dir() / filename
    target.write_bytes(data)

    original_name = Path(upload.filename).name[:255]
    return (
        jsonify(
            {
                "url": f"/api/uploads/materials/{filename}",
                "filename": filename,
                "original_name": original_name,
                "file_size": len(data),
            }
        ),
        201,
    )


@uploads_bp.route("/materials/<filename>", methods=["GET"])
@login_required
def serve_material_pdf(filename):
    if not SAFE_PDF_FILENAME_RE.match(filename):
        abort(404)

    file_url = f"/api/uploads/materials/{filename}"
    materials = CourseMaterial.query.filter_by(file_url=file_url).all()
    if materials:
        if not any(
            can_access_course_content(g.current_user, m.course_id)
            for m in materials
        ):
            return error_response(
                "FORBIDDEN", "Bạn cần ghi danh khóa học để tải tài liệu này", 403
            )
    elif g.current_user.role not in ("teacher", "admin"):
        return error_response(
            "FORBIDDEN", "Bạn không có quyền truy cập tài liệu này", 403
        )

    materials_dir = _get_materials_dir()
    as_attachment = request.args.get("download") == "1"
    response = send_from_directory(
        materials_dir,
        filename,
        mimetype="application/pdf",
        as_attachment=as_attachment,
    )
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "private, max-age=3600"
    return response
