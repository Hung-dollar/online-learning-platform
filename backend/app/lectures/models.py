"""Lecture model – Contract 5 Rev 002 (TV2)."""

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
    content_type = db.Column(db.String(20), nullable=False, default="article")
    content_url = db.Column(db.String(1024), nullable=False, default="")
    body = db.Column(db.Text, nullable=False, default="")
    order_index = db.Column(db.Integer, nullable=False, default=1)

    def to_dict(self, include_content: bool = True):
        """Serialize bài giảng theo Contract 3; ẩn nội dung nếu chưa được phép xem."""
        return {
            "id": self.id,
            "course_id": self.course_id,
            "title": self.title,
            "content_type": self.content_type,
            "content_url": self.content_url if include_content else "",
            "body": self.body if include_content else "",
            "order_index": self.order_index,
        }
