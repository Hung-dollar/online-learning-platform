"""Lecture & LectureCompletion models – Contract 5 Rev 002 & 005 (TV2)."""

from datetime import datetime, timezone

from app.core.database import db


class Lecture(db.Model):
    """Bài giảng (video hoặc bài viết) thuộc một khóa học."""

    __tablename__ = "lectures"

    id = db.Column(db.Integer, primary_key=True)
    course_id = db.Column(
        db.Integer,
        db.ForeignKey("courses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title = db.Column(db.String(255), nullable=False)
    chapter = db.Column(db.String(255), nullable=False, default="", server_default="")
    content_type = db.Column(db.String(20), nullable=False, default="article")
    content_url = db.Column(db.String(1024), nullable=False, default="")
    body = db.Column(db.Text, nullable=False, default="")
    order_index = db.Column(db.Integer, nullable=False, default=1)

    def to_dict(self, include_content: bool = True, is_completed: bool | None = None):
        """Serialize bài giảng theo Contract 3; ẩn nội dung nếu chưa được phép xem."""
        data = {
            "id": self.id,
            "course_id": self.course_id,
            "title": self.title,
            "chapter": self.chapter or "",
            "content_type": self.content_type,
            "content_url": self.content_url if include_content else "",
            "body": self.body if include_content else "",
            "order_index": self.order_index,
        }
        if is_completed is not None:
            data["is_completed"] = bool(is_completed)
        return data


class LectureCompletion(db.Model):
    """Đánh dấu bài giảng đã hoàn thành của học viên (Phase 2 – Rev 005)."""

    __tablename__ = "lecture_completions"

    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    lecture_id = db.Column(
        db.Integer,
        db.ForeignKey("lectures.id", ondelete="CASCADE"),
        primary_key=True,
        index=True,
    )
    completed_at = db.Column(
        db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )


class LectureStudy(db.Model):
    """Theo dõi thời gian học bài giảng phía server (chống bỏ qua bộ đếm 5 phút)."""

    __tablename__ = "lecture_studies"

    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    lecture_id = db.Column(
        db.Integer,
        db.ForeignKey("lectures.id", ondelete="CASCADE"),
        primary_key=True,
        index=True,
    )
    started_at = db.Column(
        db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    updated_at = db.Column(
        db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    accumulated_seconds = db.Column(
        db.Integer, nullable=False, default=0, server_default="0"
    )


class CourseMaterial(db.Model):
    """Slide PDF / tài liệu đính kèm theo từng chương của khóa học (Rev 009)."""

    __tablename__ = "course_materials"

    id = db.Column(db.Integer, primary_key=True)
    course_id = db.Column(
        db.Integer,
        db.ForeignKey("courses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title = db.Column(db.String(255), nullable=False)
    chapter = db.Column(db.String(255), nullable=False, default="", server_default="")
    file_url = db.Column(db.String(1024), nullable=False)
    file_name = db.Column(db.String(255), nullable=False, default="")
    file_size = db.Column(db.Integer, nullable=False, default=0)
    uploaded_by = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at = db.Column(
        db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    def to_dict(self):
        created = self.created_at
        if created is not None:
            if created.tzinfo is None:
                created = created.replace(tzinfo=timezone.utc)
            else:
                created = created.astimezone(timezone.utc)
            created_str = created.isoformat().replace("+00:00", "Z")
        else:
            created_str = None
        return {
            "id": self.id,
            "course_id": self.course_id,
            "title": self.title,
            "chapter": self.chapter or "",
            "file_url": self.file_url,
            "file_name": self.file_name or "",
            "file_size": int(self.file_size or 0),
            "uploaded_by": self.uploaded_by,
            "created_at": created_str,
        }
