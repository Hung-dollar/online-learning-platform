"""Lectures business logic & validation – Contract 1 & 3 (TV2)."""

import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from flask import current_app
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError

from app.core.database import db
from app.courses.models import Course
from app.courses.services import (
    can_access_course_content,
    can_manage_course,
    compute_course_progress,
    is_enrolled_learner,
)
from app.lectures.models import (
    CourseMaterial,
    Lecture,
    LectureCompletion,
    LectureStudy,
)

ALLOWED_CONTENT_TYPES = frozenset({"video", "article"})
LOCAL_MATERIAL_URL_RE = re.compile(r"^/api/uploads/materials/([a-f0-9]{32}\.pdf)$")
LOCAL_IMAGE_URL_RE = re.compile(
    r"/api/uploads/images/([a-f0-9]{32}\.(?:png|jpg|gif|webp))"
)


def extract_local_pdf_filename(file_url: str | None) -> str | None:
    if not file_url:
        return None
    match = LOCAL_MATERIAL_URL_RE.match(file_url)
    return match.group(1) if match else None


def extract_local_image_filenames(text: str | None) -> set[str]:
    if not text:
        return set()
    return set(LOCAL_IMAGE_URL_RE.findall(text))


def cleanup_unreferenced_pdfs(filenames: set[str]) -> None:
    if not filenames:
        return
    materials_dir = Path(current_app.config["UPLOAD_DIR"]) / "materials"
    for fname in filenames:
        file_url = f"/api/uploads/materials/{fname}"
        still_used = (
            CourseMaterial.query.filter_by(file_url=file_url).first() is not None
        )
        if not still_used:
            target = materials_dir / fname
            try:
                if target.exists():
                    target.unlink()
            except OSError:
                pass


def cleanup_unreferenced_images(filenames: set[str]) -> None:
    if not filenames:
        return
    upload_dir = Path(current_app.config["UPLOAD_DIR"])
    for fname in filenames:
        image_url = f"/api/uploads/images/{fname}"
        still_used = (
            Lecture.query.filter(Lecture.body.contains(image_url)).first()
            is not None
        )
        if not still_used:
            target = upload_dir / fname
            try:
                if target.exists():
                    target.unlink()
            except OSError:
                pass


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _validate_http_url(url: str) -> bool:
    """Chỉ chấp nhận URL http:// hoặc https:// hợp lệ (chống XSS javascript:...)."""
    try:
        parts = urlsplit(url)
    except ValueError:
        return False
    if parts.scheme.lower() not in ("http", "https"):
        return False
    if not parts.netloc or any(ch.isspace() for ch in url):
        return False
    return True


def _parse_positive_int(value, field_name: str):
    """Kiểm tra số nguyên dương (loại trừ bool, float và chuỗi không hợp lệ)."""
    if isinstance(value, bool):
        return None, f"{field_name} phải là số nguyên dương"
    if isinstance(value, int):
        parsed = value
    elif isinstance(value, str) and value.strip().isascii() and value.strip().isdigit():
        parsed = int(value.strip())
    else:
        return None, f"{field_name} phải là số nguyên dương"

    if parsed < 1:
        return None, f"{field_name} phải lớn hơn hoặc bằng 1"
    return parsed, None


def _validate_title(raw_title):
    if not isinstance(raw_title, str) or not raw_title.strip():
        return None, "Tiêu đề bài giảng là bắt buộc"
    title = raw_title.strip()
    if len(title) > 255:
        return None, "Tiêu đề bài giảng không được vượt quá 255 ký tự"
    return title, None


def _validate_chapter(raw_chapter):
    if raw_chapter is None:
        return "", None
    if not isinstance(raw_chapter, str):
        return None, "Tên chương phải là chuỗi văn bản"
    chapter = raw_chapter.strip()
    if len(chapter) > 255:
        return None, "Tên chương không được vượt quá 255 ký tự"
    return chapter, None


def _validate_content_type(content_type):
    if (
        not isinstance(content_type, str)
        or content_type not in ALLOWED_CONTENT_TYPES
    ):
        return None, "content_type chỉ chấp nhận 'video' hoặc 'article'"
    return content_type, None


def _validate_body(raw_body):
    if raw_body is None:
        return "", None
    if isinstance(raw_body, str):
        return raw_body.strip(), None
    return None, "Nội dung bài giảng phải là chuỗi văn bản"


def _validate_content_url(content_type: str, raw_url):
    if content_type != "video":
        return "", None
    if not isinstance(raw_url, str) or not raw_url.strip():
        return None, "Bài giảng dạng video bắt buộc có content_url"
    content_url = raw_url.strip()
    if len(content_url) > 1024 or not _validate_http_url(content_url):
        return None, "content_url phải là liên kết http:// hoặc https:// hợp lệ"
    return content_url, None


def _apply_lecture_order(
    course_id: int,
    target: Lecture | None,
    desired_pos: int | None = None,
    desired_chapter_pos: int | None = None,
) -> None:
    """Sắp xếp lại order_index liên tiếp 1..N theo từng chương, không xen kẽ chương."""
    lectures = (
        Lecture.query.filter_by(course_id=course_id)
        .order_by(Lecture.order_index.asc(), Lecture.id.asc())
        .all()
    )
    buckets: dict[str, list[Lecture]] = {}
    for lec in lectures:
        if target is not None and lec.id == target.id:
            continue
        key = (lec.chapter or "").strip()
        buckets.setdefault(key, []).append(lec)

    if target is not None:
        target_key = (target.chapter or "").strip()
        target.chapter = target_key
        if target_key not in buckets:
            buckets[target_key] = []
        bucket = buckets[target_key]
        if desired_chapter_pos is not None:
            pos = max(1, min(desired_chapter_pos, len(bucket) + 1))
            idx = pos - 1
        elif desired_pos is not None:
            before_count = 0
            for key, items in buckets.items():
                if key == target_key:
                    break
                before_count += len(items)
            rel = desired_pos - before_count
            pos = max(1, min(rel, len(bucket) + 1))
            idx = pos - 1
        else:
            idx = len(bucket)
        bucket.insert(idx, target)

    seq = 1
    for items in buckets.values():
        for lec in items:
            lec.order_index = seq
            seq += 1


def reorder_course_chapters(course_id: int, data: dict):
    """Đổi thứ tự toàn bộ chương trong khóa học và đánh lại order_index 1..N."""
    course = db.session.get(Course, course_id)
    if not course:
        return None, "NOT_FOUND", "Không tìm thấy khóa học", 404

    raw_chapters = data.get("chapters")
    if not isinstance(raw_chapters, list) or not raw_chapters:
        return (
            None,
            "BAD_REQUEST",
            "Trường chapters là bắt buộc và phải là danh sách không rỗng",
            400,
        )
    if not all(isinstance(item, str) for item in raw_chapters):
        return (
            None,
            "BAD_REQUEST",
            "Mỗi phần tử trong chapters phải là chuỗi văn bản",
            400,
        )

    desired_order: list[str] = []
    seen: set[str] = set()
    for item in raw_chapters:
        norm = item.strip()
        if norm not in seen:
            seen.add(norm)
            desired_order.append(norm)

    lectures = (
        Lecture.query.filter_by(course_id=course_id)
        .order_by(Lecture.order_index.asc(), Lecture.id.asc())
        .all()
    )
    buckets: dict[str, list[Lecture]] = {}
    for lec in lectures:
        key = (lec.chapter or "").strip()
        buckets.setdefault(key, []).append(lec)

    ordered: list[Lecture] = []
    for key in desired_order:
        if key in buckets:
            ordered.extend(buckets.pop(key))
    for items in buckets.values():
        ordered.extend(items)

    for idx, lec in enumerate(ordered, start=1):
        lec.order_index = idx
    db.session.commit()

    return [lec.to_dict(include_content=True) for lec in ordered], None, None, 200


def list_course_lectures(course_id: int, user):
    """Lấy danh sách bài giảng trong khóa học theo thứ tự tăng dần."""
    course = db.session.get(Course, course_id)
    if not course:
        return None, "NOT_FOUND", "Không tìm thấy khóa học", 404

    if not can_access_course_content(user, course_id):
        return (
            None,
            "FORBIDDEN",
            "Bạn cần đăng ký khóa học để xem bài giảng",
            403,
        )

    lectures = (
        Lecture.query.filter_by(course_id=course_id)
        .order_by(Lecture.order_index.asc(), Lecture.id.asc())
        .all()
    )
    completed_ids: set[int] = set()
    if user.role == "learner" and lectures:
        completed_ids = {
            row[0]
            for row in db.session.query(LectureCompletion.lecture_id)
            .filter(
                LectureCompletion.user_id == user.id,
                LectureCompletion.lecture_id.in_([lec.id for lec in lectures]),
            )
            .all()
        }
    return (
        [
            lec.to_dict(
                include_content=True,
                is_completed=(lec.id in completed_ids) if user.role == "learner" else False,
            )
            for lec in lectures
        ],
        None,
        None,
        200,
    )


def create_lecture(course_id: int, data: dict):
    """Tạo bài giảng mới trong khóa học (Teacher phụ trách / Admin)."""
    course = db.session.get(Course, course_id)
    if not course:
        return None, "NOT_FOUND", "Không tìm thấy khóa học", 404

    title, err = _validate_title(data.get("title"))
    if err:
        return None, "BAD_REQUEST", err, 400

    chapter, err = _validate_chapter(data.get("chapter", ""))
    if err:
        return None, "BAD_REQUEST", err, 400

    content_type, err = _validate_content_type(data.get("content_type", "article"))
    if err:
        return None, "BAD_REQUEST", err, 400

    body, err = _validate_body(data.get("body", ""))
    if err:
        return None, "BAD_REQUEST", err, 400

    content_url, err = _validate_content_url(content_type, data.get("content_url", ""))
    if err:
        return None, "BAD_REQUEST", err, 400

    raw_order = data.get("order_index")
    parsed_order = None
    if raw_order is not None and raw_order != "":
        parsed_order, err = _parse_positive_int(raw_order, "order_index")
        if err:
            return None, "BAD_REQUEST", err, 400

    raw_chapter_order = data.get("chapter_order")
    parsed_chapter_order = None
    if raw_chapter_order is not None and raw_chapter_order != "":
        parsed_chapter_order, err = _parse_positive_int(
            raw_chapter_order, "chapter_order"
        )
        if err:
            return None, "BAD_REQUEST", err, 400

    max_order = (
        db.session.query(func.max(Lecture.order_index))
        .filter(Lecture.course_id == course_id)
        .scalar()
    )
    lecture = Lecture(
        course_id=course_id,
        title=title,
        chapter=chapter,
        content_type=content_type,
        content_url=content_url,
        body=body,
        order_index=(max_order or 0) + 1,
    )
    db.session.add(lecture)
    db.session.flush()
    _apply_lecture_order(
        course_id,
        lecture,
        desired_pos=parsed_order,
        desired_chapter_pos=parsed_chapter_order,
    )
    db.session.commit()
    return lecture.to_dict(include_content=True), None, None, 201


def update_lecture(lecture_id: int, data: dict, user):
    """Cập nhật bài giảng (bắt buộc kiểm tra quyền quản lý khóa học chứa bài giảng)."""
    lecture = db.session.get(Lecture, lecture_id)
    if not lecture:
        return None, "NOT_FOUND", "Không tìm thấy bài giảng", 404

    if not can_manage_course(user, lecture.course_id):
        return (
            None,
            "FORBIDDEN",
            "Không có quyền chỉnh sửa bài giảng thuộc khóa học này",
            403,
        )

    title = lecture.title
    if "title" in data:
        title, err = _validate_title(data.get("title"))
        if err:
            return None, "BAD_REQUEST", err, 400

    chapter = lecture.chapter or ""
    if "chapter" in data:
        chapter, err = _validate_chapter(data.get("chapter"))
        if err:
            return None, "BAD_REQUEST", err, 400

    content_type = lecture.content_type
    if "content_type" in data:
        content_type, err = _validate_content_type(data.get("content_type"))
        if err:
            return None, "BAD_REQUEST", err, 400

    body = lecture.body
    if "body" in data:
        body, err = _validate_body(data.get("body"))
        if err:
            return None, "BAD_REQUEST", err, 400

    raw_url = (
        data.get("content_url") if "content_url" in data else lecture.content_url
    )
    content_url, err = _validate_content_url(content_type, raw_url)
    if err:
        return None, "BAD_REQUEST", err, 400

    chapter_changed = (lecture.chapter or "").strip() != chapter

    parsed_order = None
    reorder = False
    if "order_index" in data and data.get("order_index") is not None:
        parsed_order, err = _parse_positive_int(
            data.get("order_index"), "order_index"
        )
        if err:
            return None, "BAD_REQUEST", err, 400
        reorder = True

    parsed_chapter_order = None
    if "chapter_order" in data and data.get("chapter_order") is not None:
        parsed_chapter_order, err = _parse_positive_int(
            data.get("chapter_order"), "chapter_order"
        )
        if err:
            return None, "BAD_REQUEST", err, 400
        reorder = True

    old_images = extract_local_image_filenames(lecture.body)
    lecture.title = title
    lecture.chapter = chapter
    lecture.content_type = content_type
    lecture.content_url = content_url
    lecture.body = body
    if reorder or chapter_changed:
        _apply_lecture_order(
            lecture.course_id,
            lecture,
            desired_pos=parsed_order,
            desired_chapter_pos=parsed_chapter_order,
        )
    db.session.commit()

    removed_images = old_images - extract_local_image_filenames(lecture.body)
    if removed_images:
        cleanup_unreferenced_images(removed_images)

    return lecture.to_dict(include_content=True), None, None, 200


def delete_lecture(lecture_id: int, user):
    """Xóa bài giảng (bắt buộc kiểm tra quyền quản lý khóa học chứa bài giảng)."""
    lecture = db.session.get(Lecture, lecture_id)
    if not lecture:
        return None, "NOT_FOUND", "Không tìm thấy bài giảng", 404

    if not can_manage_course(user, lecture.course_id):
        return (
            None,
            "FORBIDDEN",
            "Không có quyền xóa bài giảng thuộc khóa học này",
            403,
        )

    course_id = lecture.course_id
    old_images = extract_local_image_filenames(lecture.body)
    db.session.delete(lecture)
    db.session.flush()
    _apply_lecture_order(course_id, None, None)
    db.session.commit()
    if old_images:
        cleanup_unreferenced_images(old_images)
    return {"message": "Đã xóa bài giảng"}, None, None, 200


def record_lecture_heartbeat(lecture_id: int, user, elapsed_delta=0):
    """Ghi nhận tiến độ thời gian học thực tế của học viên phía server."""
    lecture = db.session.get(Lecture, lecture_id)
    if not lecture:
        return None, "NOT_FOUND", "Không tìm thấy bài giảng", 404

    if not is_enrolled_learner(user, lecture.course_id):
        return (
            None,
            "FORBIDDEN",
            "Bạn cần ghi danh khóa học để học bài giảng này",
            403,
        )

    if isinstance(elapsed_delta, bool) or not isinstance(elapsed_delta, int):
        return None, "BAD_REQUEST", "elapsed_delta phải là số nguyên", 400

    min_seconds = max(0, int(current_app.config.get("MIN_LECTURE_STUDY_SECONDS", 300)))
    safe_delta = max(0, elapsed_delta)
    now = datetime.now(timezone.utc)

    study = db.session.get(LectureStudy, (user.id, lecture_id))
    if study is None:
        study = LectureStudy(
            user_id=user.id,
            lecture_id=lecture_id,
            started_at=now,
            updated_at=now,
            accumulated_seconds=0,
        )
        db.session.add(study)
        try:
            db.session.commit()
        except IntegrityError:
            db.session.rollback()
            study = db.session.get(LectureStudy, (user.id, lecture_id))
    else:
        wall_delta = max(0, int((now - _ensure_utc(study.updated_at)).total_seconds()))
        allowed_increment = min(safe_delta, wall_delta + 5)
        if allowed_increment > 0:
            cap = max(min_seconds, 3600)
            study.accumulated_seconds = min(
                cap, (study.accumulated_seconds or 0) + allowed_increment
            )
            study.updated_at = now
            db.session.commit()
        elif safe_delta == 0:
            # Không ghi đè updated_at nếu chỉ đọc trạng thái
            pass

    elapsed = int(study.accumulated_seconds or 0) if study else 0
    return (
        {
            "lecture_id": lecture_id,
            "elapsed_seconds": elapsed,
            "required_seconds": min_seconds,
        },
        None,
        None,
        200,
    )


def set_lecture_completion(lecture_id: int, user, completed: bool):
    """Đánh dấu hoặc bỏ đánh dấu hoàn thành bài giảng (có kiểm tra thời gian học phía server)."""
    lecture = db.session.get(Lecture, lecture_id)
    if not lecture:
        return None, "NOT_FOUND", "Không tìm thấy bài giảng", 404

    if not is_enrolled_learner(user, lecture.course_id):
        return (
            None,
            "FORBIDDEN",
            "Bạn cần ghi danh khóa học để cập nhật tiến độ bài giảng",
            403,
        )

    existing = db.session.get(LectureCompletion, (user.id, lecture_id))
    if completed:
        if not existing:
            min_seconds = max(
                0, int(current_app.config.get("MIN_LECTURE_STUDY_SECONDS", 300))
            )
            if min_seconds > 0:
                now = datetime.now(timezone.utc)
                study = db.session.get(LectureStudy, (user.id, lecture_id))
                if study is None:
                    remaining = min_seconds
                    return (
                        None,
                        "STUDY_TIME_INSUFFICIENT",
                        f"Bạn cần học bài giảng tối thiểu {max(1, min_seconds // 60)} phút trước khi hoàn thành (còn khoảng {remaining} giây).",
                        409,
                    )
                wall_elapsed = max(
                    0, int((now - _ensure_utc(study.started_at)).total_seconds())
                )
                accumulated = int(study.accumulated_seconds or 0)
                required_acc = max(1, min_seconds - 15)
                if wall_elapsed < min_seconds or accumulated < required_acc:
                    remaining = max(
                        min_seconds - wall_elapsed,
                        required_acc - accumulated,
                        1,
                    )
                    return (
                        None,
                        "STUDY_TIME_INSUFFICIENT",
                        f"Bạn chưa học đủ thời gian tối thiểu {max(1, min_seconds // 60)} phút cho bài giảng này (còn khoảng {remaining} giây).",
                        409,
                    )
            db.session.add(
                LectureCompletion(user_id=user.id, lecture_id=lecture_id)
            )
            try:
                db.session.commit()
            except IntegrityError:
                db.session.rollback()
    else:
        if existing:
            db.session.delete(existing)
            db.session.commit()

    progress = compute_course_progress(lecture.course_id, user.id)
    return (
        {
            "completed": completed,
            "lecture_id": lecture_id,
            "progress": progress,
        },
        None,
        None,
        200,
    )


def list_course_materials(course_id: int, user):
    """Lấy danh sách slide PDF / tài liệu đính kèm của khóa học."""
    course = db.session.get(Course, course_id)
    if not course:
        return None, "NOT_FOUND", "Không tìm thấy khóa học", 404

    if not can_access_course_content(user, course_id):
        return (
            None,
            "FORBIDDEN",
            "Bạn cần đăng ký khóa học để xem tài liệu này",
            403,
        )

    materials = (
        CourseMaterial.query.filter_by(course_id=course_id)
        .order_by(CourseMaterial.chapter.asc(), CourseMaterial.id.asc())
        .all()
    )
    return [m.to_dict() for m in materials], None, None, 200


def create_course_material(course_id: int, data: dict, user):
    """Thêm tài liệu / slide PDF vào khóa học (Teacher phụ trách / Admin)."""
    course = db.session.get(Course, course_id)
    if not course:
        return None, "NOT_FOUND", "Không tìm thấy khóa học", 404

    raw_title = data.get("title")
    if not isinstance(raw_title, str) or not raw_title.strip():
        return None, "BAD_REQUEST", "Tiêu đề tài liệu là bắt buộc", 400
    title = raw_title.strip()
    if len(title) > 255:
        return None, "BAD_REQUEST", "Tiêu đề tài liệu không được vượt quá 255 ký tự", 400

    chapter, err = _validate_chapter(data.get("chapter", ""))
    if err:
        return None, "BAD_REQUEST", err, 400

    raw_url = data.get("file_url")
    if not isinstance(raw_url, str) or not raw_url.strip():
        return None, "BAD_REQUEST", "Đường dẫn tài liệu (file_url) là bắt buộc", 400
    file_url = raw_url.strip()
    if len(file_url) > 1024 or not (
        LOCAL_MATERIAL_URL_RE.match(file_url) or _validate_http_url(file_url)
    ):
        return (
            None,
            "BAD_REQUEST",
            "file_url phải là tệp PDF đã tải lên hoặc liên kết http:// / https:// hợp lệ",
            400,
        )

    raw_name = data.get("file_name", "")
    file_name = raw_name.strip()[:255] if isinstance(raw_name, str) else ""

    raw_size = data.get("file_size", 0)
    if isinstance(raw_size, bool) or not isinstance(raw_size, int) or raw_size < 0:
        file_size = 0
    else:
        file_size = raw_size

    material = CourseMaterial(
        course_id=course_id,
        title=title,
        chapter=chapter,
        file_url=file_url,
        file_name=file_name,
        file_size=file_size,
        uploaded_by=user.id if user else None,
    )
    db.session.add(material)
    db.session.commit()
    return material.to_dict(), None, None, 201


def delete_course_material(material_id: int, user):
    """Xóa tài liệu / slide PDF khỏi khóa học (kèm xóa file cục bộ nếu không còn tham chiếu)."""
    material = db.session.get(CourseMaterial, material_id)
    if not material:
        return None, "NOT_FOUND", "Không tìm thấy tài liệu", 404

    if not can_manage_course(user, material.course_id):
        return (
            None,
            "FORBIDDEN",
            "Không có quyền xóa tài liệu thuộc khóa học này",
            403,
        )

    file_url = material.file_url
    db.session.delete(material)
    db.session.commit()

    fname = extract_local_pdf_filename(file_url)
    if fname:
        cleanup_unreferenced_pdfs({fname})

    return {"message": "Đã xóa tài liệu"}, None, None, 200
