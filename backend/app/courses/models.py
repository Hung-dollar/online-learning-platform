"""Course, CourseTeacher, Enrollment models – Contract 5 Rev 001 (TV1)."""

from datetime import datetime, timezone

from app.core.database import db


class Course(db.Model):
    __tablename__ = "courses"

    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(255), nullable=False)
    description = db.Column(db.Text, nullable=True)
    created_by = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    created_at = db.Column(
        db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    # Relationships
    creator = db.relationship("User", foreign_keys=[created_by])
    teachers = db.relationship(
        "CourseTeacher",
        backref="course",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )
    enrollments = db.relationship(
        "Enrollment",
        backref="course",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )
    lectures = db.relationship(
        "Lecture",
        backref="course",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )
    quizzes = db.relationship(
        "Quiz",
        backref="course",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )
    materials = db.relationship(
        "CourseMaterial",
        backref="course",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )
    enrollment_requests = db.relationship(
        "EnrollmentRequest",
        backref="course",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )

    def to_dict(self):
        return {
            "id": self.id,
            "title": self.title,
            "description": self.description,
            "created_by": self.created_by,
            "created_at": self.created_at.isoformat(),
        }


class CourseTeacher(db.Model):
    __tablename__ = "course_teachers"

    course_id = db.Column(
        db.Integer,
        db.ForeignKey("courses.id", ondelete="CASCADE"),
        primary_key=True,
    )
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )

    # Relationship to fetch teacher info
    teacher = db.relationship("User", foreign_keys=[user_id])


class Enrollment(db.Model):
    __tablename__ = "enrollments"

    course_id = db.Column(
        db.Integer,
        db.ForeignKey("courses.id", ondelete="CASCADE"),
        primary_key=True,
    )
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    enrolled_at = db.Column(
        db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    student = db.relationship("User", foreign_keys=[user_id])


class EnrollmentRequest(db.Model):
    __tablename__ = "enrollment_requests"

    course_id = db.Column(db.Integer, db.ForeignKey("courses.id", ondelete="CASCADE"), primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
