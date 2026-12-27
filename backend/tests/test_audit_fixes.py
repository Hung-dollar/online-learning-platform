"""Regression unittest suite verifying all 16 security, logic, and design fixes."""

from datetime import datetime, timedelta, timezone
import io
import os
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from werkzeug.security import generate_password_hash

from app import create_app
from app.auth.models import User
from app.auth.services import clear_login_rate_limits
from app.core.database import db
from app.courses.models import Course, CourseTeacher, Enrollment, EnrollmentRequest
from app.lectures.models import CourseMaterial, Lecture, LectureStudy
from app.quizzes.models import Quiz, QuizQuestion


class AuditFixesTestCase(unittest.TestCase):
    def setUp(self):
        self._tmpdir = tempfile.TemporaryDirectory()
        os.environ["DATABASE_URL"] = "sqlite://"
        os.environ["SECRET_KEY"] = "audit-test-secret"
        os.environ["UPLOAD_DIR"] = self._tmpdir.name
        os.environ["MIN_LECTURE_STUDY_SECONDS"] = "300"
        os.environ["LOGIN_RATE_LIMIT_MAX"] = "3"
        os.environ["LOGIN_RATE_LIMIT_WINDOW"] = "60"

        clear_login_rate_limits()
        self.app = create_app()
        self.app.config["TESTING"] = True
        self.ctx = self.app.app_context()
        self.ctx.push()
        db.create_all()

        self.admin = User(
            email="admin@audit.test",
            password_hash=generate_password_hash("admin123"),
            full_name="Admin User",
            role="admin",
        )
        self.teacher = User(
            email="teacher@audit.test",
            password_hash=generate_password_hash("teach123"),
            full_name="Teacher User",
            role="teacher",
        )
        self.l1 = User(
            email="l1@audit.test",
            password_hash=generate_password_hash("learn123"),
            full_name="Learner One",
            role="learner",
        )
        self.l2 = User(
            email="l2@audit.test",
            password_hash=generate_password_hash("learn123"),
            full_name="Learner Two",
            role="learner",
        )
        db.session.add_all([self.admin, self.teacher, self.l1, self.l2])
        db.session.flush()

        self.course = Course(
            title="IT4409 Web",
            description="Security audit course",
            created_by=self.admin.id,
        )
        db.session.add(self.course)
        db.session.flush()
        db.session.add(CourseTeacher(course_id=self.course.id, user_id=self.teacher.id))
        db.session.add(Enrollment(course_id=self.course.id, user_id=self.l1.id))

        self.lecture = Lecture(
            course_id=self.course.id,
            title="Lecture 1",
            content_type="article",
            body="Hello world",
            order_index=1,
        )
        db.session.add(self.lecture)

        self.quiz = Quiz(
            course_id=self.course.id,
            title="Quiz 1",
            duration_minutes=15,
        )
        db.session.add(self.quiz)
        db.session.flush()
        self.qq = QuizQuestion(
            quiz_id=self.quiz.id,
            question_text="2 + 2 = ?",
            options_json=["3", "4"],
            correct_index=1,
        )
        db.session.add(self.qq)
        db.session.commit()

    def tearDown(self):
        clear_login_rate_limits()
        db.session.remove()
        db.drop_all()
        self.ctx.pop()
        self._tmpdir.cleanup()

    def _login(self, email, password):
        client = self.app.test_client()
        r = client.post("/api/auth/login", json={"email": email, "password": password})
        self.assertEqual(r.status_code, 200, r.get_data(as_text=True))
        return client, r.get_json()["csrf_token"]

    def test_non_dict_and_non_string_payloads_return_400(self):
        c = self.app.test_client()
        self.assertEqual(c.post("/api/auth/register", json=["bad"]).status_code, 400)
        self.assertEqual(
            c.post(
                "/api/auth/register",
                json={"email": 123, "password": True, "full_name": ["x"]},
            ).status_code,
            400,
        )
        self.assertEqual(c.post("/api/auth/login", json=["bad"]).status_code, 400)
        self.assertEqual(
            c.post("/api/auth/login", json={"email": 999, "password": 123}).status_code,
            400,
        )

        ac, acsrf = self._login("admin@audit.test", "admin123")
        ah = {"X-CSRF-Token": acsrf}
        self.assertEqual(ac.post("/api/admin/courses", json=["x"], headers=ah).status_code, 400)
        self.assertEqual(ac.post("/api/admin/courses", json={"title": 12345}, headers=ah).status_code, 400)
        self.assertEqual(ac.post("/api/admin/courses", json={"title": "   "}, headers=ah).status_code, 400)
        self.assertEqual(
            ac.patch(f"/api/admin/users/{self.l1.id}/role", json=["x"], headers=ah).status_code,
            400,
        )

    def test_register_validation_rejects_blank_short_password_and_bad_email(self):
        c = self.app.test_client()
        for payload in (
            {"email": "   ", "password": "password123", "full_name": "Valid Name"},
            {"email": "not-an-email", "password": "password123", "full_name": "Valid Name"},
            {"email": "ok@audit.test", "password": "1", "full_name": "Valid Name"},
            {"email": "ok@audit.test", "password": "password123", "full_name": "A"},
        ):
            r = c.post("/api/auth/register", json=payload)
            self.assertEqual(r.status_code, 400, f"Expected 400 for {payload}, got {r.status_code}")

    def test_login_rate_limit_and_session_revocation_on_password_change(self):
        c = self.app.test_client()
        for _ in range(3):
            r = c.post("/api/auth/login", json={"email": "l1@audit.test", "password": "wrong"})
            self.assertEqual(r.status_code, 401)
        r_blocked = c.post("/api/auth/login", json={"email": "l1@audit.test", "password": "wrong"})
        self.assertEqual(r_blocked.status_code, 429)
        self.assertEqual(r_blocked.get_json()["error"]["code"], "RATE_LIMITED")

        clear_login_rate_limits()
        c1, csrf1 = self._login("l1@audit.test", "learn123")
        c2, _ = self._login("l1@audit.test", "learn123")
        r_chg = c1.post(
            "/api/auth/change-password",
            json={"current_password": "learn123", "new_password": "newpass123"},
            headers={"X-CSRF-Token": csrf1},
        )
        self.assertEqual(r_chg.status_code, 200)
        # Current browser stays logged in, second browser session is revoked
        self.assertEqual(c1.get("/api/auth/me").status_code, 200)
        self.assertEqual(c2.get("/api/auth/me").status_code, 401)

    def test_admin_role_protection_404_and_orphan_cleanup(self):
        ac, acsrf = self._login("admin@audit.test", "admin123")
        ah = {"X-CSRF-Token": acsrf}

        self.assertEqual(
            ac.patch(f"/api/admin/users/{self.admin.id}/role", json={"role": "learner"}, headers=ah).status_code,
            403,
        )
        self.assertEqual(
            ac.patch("/api/admin/users/999999/role", json={"role": "teacher"}, headers=ah).status_code,
            404,
        )

        # Demote teacher -> removes course_teachers
        r_dem = ac.patch(
            f"/api/admin/users/{self.teacher.id}/role",
            json={"role": "learner"},
            headers=ah,
        )
        self.assertEqual(r_dem.status_code, 200)
        self.assertIsNone(CourseTeacher.query.filter_by(user_id=self.teacher.id).first())

        # Promote enrolled learner -> removes enrollments
        r_pro = ac.patch(
            f"/api/admin/users/{self.l1.id}/role",
            json={"role": "teacher"},
            headers=ah,
        )
        self.assertEqual(r_pro.status_code, 200)
        self.assertIsNone(Enrollment.query.filter_by(user_id=self.l1.id).first())

    def test_retake_blocks_peeking_previous_attempt_and_returns_active_attempt(self):
        lc, lcsrf = self._login("l1@audit.test", "learn123")
        lh = {"X-CSRF-Token": lcsrf}

        sub = lc.post(
            f"/api/quizzes/{self.quiz.id}/attempts",
            json={"answers": [{"question_id": self.qq.id, "selected_index": 0}]},
            headers=lh,
        )
        self.assertEqual(sub.status_code, 201)
        att1_id = sub.get_json()["attempt_id"]

        # Before retake starts, learner can review attempt 1 and quiz returns my_attempts in course detail
        detail_res = lc.get(f"/api/courses/{self.course.id}").get_json()
        self.assertEqual(len(detail_res["quizzes"][0]["my_attempts"]), 1)
        self.assertEqual(lc.get(f"/api/quizzes/{self.quiz.id}/attempts/{att1_id}").status_code, 200)

        # Start retake -> review attempt 1 blocked with 409 ATTEMPT_IN_PROGRESS
        st = lc.post(f"/api/quizzes/{self.quiz.id}/start", json={}, headers=lh)
        self.assertEqual(st.status_code, 201)
        q_info = lc.get(f"/api/quizzes/{self.quiz.id}").get_json()["quiz"]
        self.assertIsNotNone(q_info["active_attempt"])

        peek = lc.get(f"/api/quizzes/{self.quiz.id}/attempts/{att1_id}")
        self.assertEqual(peek.status_code, 409)
        self.assertEqual(peek.get_json()["error"]["code"], "ATTEMPT_IN_PROGRESS")

    def test_kicked_learner_dashboard_and_teacher_results_exclude_orphan_attempts(self):
        lc, lcsrf = self._login("l1@audit.test", "learn123")
        tc, tcsrf = self._login("teacher@audit.test", "teach123")
        lh = {"X-CSRF-Token": lcsrf}
        th = {"X-CSRF-Token": tcsrf}

        lc.post(
            f"/api/quizzes/{self.quiz.id}/attempts",
            json={"answers": [{"question_id": self.qq.id, "selected_index": 1}]},
            headers=lh,
        )
        self.assertEqual(len(tc.get(f"/api/quizzes/{self.quiz.id}/results").get_json()["results"]), 1)

        tc.delete(f"/api/courses/{self.course.id}/students/{self.l1.id}", headers=th)

        dash = lc.get("/api/users/me/dashboard").get_json()
        self.assertEqual(len(dash["recent_attempts"]), 0)
        self.assertEqual(dash["stats"]["total_attempts"], 0)
        self.assertEqual(len(tc.get(f"/api/quizzes/{self.quiz.id}/results").get_json()["results"]), 0)

    def test_upload_authorization_private_cache_and_course_delete_cleans_disk(self):
        tc, tcsrf = self._login("teacher@audit.test", "teach123")
        l1c, _ = self._login("l1@audit.test", "learn123")
        l2c, _ = self._login("l2@audit.test", "learn123")
        ac, acsrf = self._login("admin@audit.test", "admin123")
        th = {"X-CSRF-Token": tcsrf}
        ah = {"X-CSRF-Token": acsrf}

        png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16
        pdf = b"%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF\n"
        r_img = tc.post(
            "/api/uploads/images",
            data={"file": (io.BytesIO(png), "img.png")},
            content_type="multipart/form-data",
            headers=th,
        ).get_json()
        r_pdf = tc.post(
            "/api/uploads/materials",
            data={"file": (io.BytesIO(pdf), "handout.pdf")},
            content_type="multipart/form-data",
            headers=th,
        ).get_json()

        # Draft files blocked for learners
        self.assertEqual(l1c.get(r_img["url"]).status_code, 403)
        self.assertEqual(l1c.get(r_pdf["url"]).status_code, 403)

        # Attach to course
        tc.put(f"/api/lectures/{self.lecture.id}", json={"body": f"![ok]({r_img['url']})"}, headers=th)
        tc.post(
            f"/api/courses/{self.course.id}/materials",
            json={"title": "Slide", "file_url": r_pdf["url"]},
            headers=th,
        )

        # Enrolled l1 allowed with Cache-Control: private; unenrolled l2 blocked 403
        g1_img = l1c.get(r_img["url"])
        self.assertEqual(g1_img.status_code, 200)
        self.assertIn("private", g1_img.headers.get("Cache-Control", ""))
        g1_img.close()

        g1_pdf = l1c.get(r_pdf["url"])
        self.assertEqual(g1_pdf.status_code, 200)
        self.assertIn("private", g1_pdf.headers.get("Cache-Control", ""))
        g1_pdf.close()

        self.assertEqual(l2c.get(r_img["url"]).status_code, 403)
        self.assertEqual(l2c.get(r_pdf["url"]).status_code, 403)

        # Delete course -> both files removed from disk
        img_path = Path(self._tmpdir.name) / r_img["filename"]
        pdf_path = Path(self._tmpdir.name) / "materials" / r_pdf["filename"]
        self.assertTrue(img_path.exists())
        self.assertTrue(pdf_path.exists())

        self.assertEqual(ac.delete(f"/api/admin/courses/{self.course.id}", headers=ah).status_code, 200)
        self.assertFalse(img_path.exists())
        self.assertFalse(pdf_path.exists())

    def test_server_side_lecture_study_timer(self):
        lc, lcsrf = self._login("l1@audit.test", "learn123")
        lh = {"X-CSRF-Token": lcsrf}

        early = lc.post(f"/api/lectures/{self.lecture.id}/complete", headers=lh)
        self.assertEqual(early.status_code, 409)
        self.assertEqual(early.get_json()["error"]["code"], "STUDY_TIME_INSUFFICIENT")

        # Initialize study row & simulate 305s elapsed
        hb = lc.post(f"/api/lectures/{self.lecture.id}/heartbeat", json={"elapsed_delta": 0}, headers=lh)
        self.assertEqual(hb.status_code, 200)
        study = db.session.get(LectureStudy, (self.l1.id, self.lecture.id))
        study.started_at = datetime.now(timezone.utc) - timedelta(seconds=310)
        study.updated_at = datetime.now(timezone.utc) - timedelta(seconds=305)
        study.accumulated_seconds = 290
        db.session.commit()

        hb2 = lc.post(f"/api/lectures/{self.lecture.id}/heartbeat", json={"elapsed_delta": 15}, headers=lh)
        self.assertEqual(hb2.status_code, 200)
        self.assertGreaterEqual(hb2.get_json()["elapsed_seconds"], 300)

        ok = lc.post(f"/api/lectures/{self.lecture.id}/complete", headers=lh)
        self.assertEqual(ok.status_code, 200)

    def test_admin_can_access_discussions_video_history_and_approve_enrollment(self):
        ac, acsrf = self._login("admin@audit.test", "admin123")
        ah = {"X-CSRF-Token": acsrf}

        disc = ac.post(
            f"/api/courses/{self.course.id}/discussions",
            json={"title": "Admin Announcement", "content": "Welcome"},
            headers=ah,
        )
        self.assertEqual(disc.status_code, 201)
        disc_id = disc.get_json()["id"]

        self.assertEqual(ac.get(f"/api/courses/{self.course.id}/discussions").status_code, 200)
        self.assertEqual(ac.patch(f"/api/discussions/{disc_id}/pin", json={"is_pinned": True}, headers=ah).status_code, 200)
        self.assertEqual(ac.get(f"/api/courses/{self.course.id}/video-calls/history").status_code, 200)

        # Admin passes @course_member & moderator check on POST /video-calls/token (503 unconfigured LiveKit, NOT 403)
        r_tok = ac.post(f"/api/courses/{self.course.id}/video-calls/token", json={}, headers=ah)
        self.assertEqual(r_tok.status_code, 503)

        # Admin overview dashboard endpoint
        ov_res = ac.get("/api/admin/overview")
        self.assertEqual(ov_res.status_code, 200)
        ov = ov_res.get_json()
        self.assertEqual(ov["stats"]["total_courses"], 1)
        self.assertEqual(ov["stats"]["total_discussions"], 1)
        self.assertEqual(len(ov["courses_overview"]), 1)
        self.assertEqual(len(ov["recent_discussions"]), 1)

        l1c, _ = self._login("l1@audit.test", "learn123")
        self.assertEqual(l1c.get("/api/admin/overview").status_code, 403)

        db.session.add(EnrollmentRequest(course_id=self.course.id, user_id=self.l2.id))
        db.session.commit()
        detail = ac.get(f"/api/courses/{self.course.id}").get_json()
        self.assertEqual(len(detail["pending_students"]), 1)

        rev = ac.post(
            f"/api/courses/{self.course.id}/enrollment-requests/{self.l2.id}/approve",
            headers=ah,
        )
        self.assertEqual(rev.status_code, 200)
        self.assertTrue(rev.get_json()["is_enrolled"])

    def test_payload_too_large_returns_vietnamese_d8_json(self):
        self.app.config["MAX_CONTENT_LENGTH"] = 64
        tc, tcsrf = self._login("teacher@audit.test", "teach123")
        r = tc.post(
            "/api/uploads/materials",
            data={"file": (io.BytesIO(b"%PDF-" + b"0" * 200), "big.pdf")},
            content_type="multipart/form-data",
            headers={"X-CSRF-Token": tcsrf},
        )
        self.assertEqual(r.status_code, 413)
        self.assertEqual(r.get_json()["error"]["code"], "PAYLOAD_TOO_LARGE")
        self.assertIn("25MB", r.get_json()["error"]["message"])

    def test_admin_create_ban_unban_and_delete_user(self):
        ac, acsrf = self._login("admin@audit.test", "admin123")
        ah = {"X-CSRF-Token": acsrf}

        # Admin cannot create 'admin' role directly
        bad_role = ac.post(
            "/api/admin/users",
            json={
                "email": "boss@audit.test",
                "password": "password123",
                "full_name": "Boss",
                "role": "admin",
            },
            headers=ah,
        )
        self.assertEqual(bad_role.status_code, 400)

        # Admin creates teacher directly
        r_create = ac.post(
            "/api/admin/users",
            json={
                "email": "newteacher@audit.test",
                "password": "password123",
                "full_name": "New Teacher",
                "role": "teacher",
            },
            headers=ah,
        )
        self.assertEqual(r_create.status_code, 201)
        new_uid = r_create.get_json()["user"]["id"]
        self.assertEqual(r_create.get_json()["user"]["role"], "teacher")
        self.assertFalse(r_create.get_json()["user"]["is_banned"])

        # Duplicate email rejected 409
        r_dup = ac.post(
            "/api/admin/users",
            json={
                "email": "newteacher@audit.test",
                "password": "password123",
                "full_name": "Dup Teacher",
                "role": "teacher",
            },
            headers=ah,
        )
        self.assertEqual(r_dup.status_code, 409)

        # Created teacher logs in
        tc, _ = self._login("newteacher@audit.test", "password123")
        self.assertEqual(tc.get("/api/auth/me").status_code, 200)

        # Admin cannot ban or delete self
        self.assertEqual(
            ac.patch(f"/api/admin/users/{self.admin.id}/status", json={"is_banned": True}, headers=ah).status_code,
            403,
        )
        self.assertEqual(
            ac.delete(f"/api/admin/users/{self.admin.id}", headers=ah).status_code,
            403,
        )

        # Ban revokes active session immediately & blocks login
        r_ban = ac.patch(
            f"/api/admin/users/{new_uid}/status",
            json={"is_banned": True},
            headers=ah,
        )
        self.assertEqual(r_ban.status_code, 200)
        self.assertTrue(r_ban.get_json()["user"]["is_banned"])
        self.assertEqual(tc.get("/api/auth/me").status_code, 401)
        r_login_banned = self.app.test_client().post(
            "/api/auth/login",
            json={"email": "newteacher@audit.test", "password": "password123"},
        )
        self.assertEqual(r_login_banned.status_code, 403)
        self.assertEqual(r_login_banned.get_json()["error"]["code"], "ACCOUNT_BANNED")

        # Unban restores login
        r_unban = ac.patch(
            f"/api/admin/users/{new_uid}/status",
            json={"is_banned": False},
            headers=ah,
        )
        self.assertEqual(r_unban.status_code, 200)
        self.assertFalse(r_unban.get_json()["user"]["is_banned"])
        tc2, _ = self._login("newteacher@audit.test", "password123")
        self.assertEqual(tc2.get("/api/auth/me").status_code, 200)

        # Permanent delete cleans up user and returns 404 on repeat
        r_del = ac.delete(f"/api/admin/users/{new_uid}", headers=ah)
        self.assertEqual(r_del.status_code, 200)
        self.assertIsNone(db.session.get(User, new_uid))
        self.assertEqual(ac.delete(f"/api/admin/users/{new_uid}", headers=ah).status_code, 404)


if __name__ == "__main__":
    unittest.main()
