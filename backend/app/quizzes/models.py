"""Quiz, QuizQuestion, QuizAttempt models – Contract 5 Rev 002 (TV2)."""

from datetime import datetime, timezone

from app.core.database import db


def format_utc(dt: datetime | None) -> str | None:
    """Chuẩn hóa datetime về chuỗi ISO-8601 UTC."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat()


class Quiz(db.Model):
    """Bài kiểm tra trắc nghiệm trong khóa học."""

    __tablename__ = "quizzes"

    id = db.Column(db.Integer, primary_key=True)
    course_id = db.Column(
        db.Integer,
        db.ForeignKey("courses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title = db.Column(db.String(255), nullable=False)
    duration_minutes = db.Column(db.Integer, nullable=False, default=15)

    questions = db.relationship(
        "QuizQuestion",
        backref="quiz",
        cascade="all, delete-orphan",
        order_by="QuizQuestion.id",
    )
    attempts = db.relationship(
        "QuizAttempt",
        backref="quiz",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )

    def to_summary_dict(self, question_count: int | None = None):
        """Serialize tóm tắt bài kiểm tra cho danh sách trong chi tiết khóa học."""
        return {
            "id": self.id,
            "course_id": self.course_id,
            "title": self.title,
            "duration_minutes": self.duration_minutes,
            "question_count": (
                question_count if question_count is not None else len(self.questions)
            ),
        }

    def to_dict(self, include_answers: bool = False):
        """Serialize chi tiết bài kiểm tra; mặc định ẩn đáp án đúng."""
        return {
            "id": self.id,
            "course_id": self.course_id,
            "title": self.title,
            "duration_minutes": self.duration_minutes,
            "questions": [
                q.to_dict(include_answer=include_answers) for q in self.questions
            ],
        }


class QuizQuestion(db.Model):
    """Câu hỏi trắc nghiệm thuộc một bài kiểm tra."""

    __tablename__ = "quiz_questions"

    id = db.Column(db.Integer, primary_key=True)
    quiz_id = db.Column(
        db.Integer,
        db.ForeignKey("quizzes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    question_text = db.Column(db.Text, nullable=False)
    options_json = db.Column(db.JSON, nullable=False)
    correct_index = db.Column(db.Integer, nullable=False)

    def to_dict(self, include_answer: bool = False):
        """Serialize câu hỏi; tuyệt đối chỉ kèm correct_index khi include_answer=True."""
        payload = {
            "id": self.id,
            "question_text": self.question_text,
            "options": list(self.options_json or []),
        }
        if include_answer:
            payload["correct_index"] = self.correct_index
        return payload


class QuizAttempt(db.Model):
    """Lượt làm bài và kết quả chấm điểm của học viên."""

    __tablename__ = "quiz_attempts"

    id = db.Column(db.Integer, primary_key=True)
    quiz_id = db.Column(
        db.Integer,
        db.ForeignKey("quizzes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    answers_json = db.Column(db.JSON, nullable=False)
    score = db.Column(db.Float, nullable=False)
    max_score = db.Column(db.Float, nullable=False)
    submitted_at = db.Column(
        db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    student = db.relationship("User", foreign_keys=[user_id])
