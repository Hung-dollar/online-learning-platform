"""T1.6 end-to-end test chạy trên Docker Compose (Admin -> Teacher -> Learner).

Yêu cầu môi trường đang chạy:
    docker compose up --build -d
    docker compose exec backend flask db upgrade
    docker compose exec backend python seed.py

Chạy từ root repo (hoặc từ container backend nếu set E2E_FRONTEND_URL):
    python backend/tests/test_e2e_docker.py
    docker compose exec backend python tests/test_e2e_docker.py  # bỏ qua frontend nếu set E2E_SKIP_FRONTEND=1

Biến môi trường tùy chọn:
    E2E_API_BASE       (mặc định http://localhost:5000/api)
    E2E_FRONTEND_URL   (mặc định http://localhost:5173)
    E2E_SKIP_FRONTEND  = 1 để bỏ qua kiểm tra Vite dev server
    E2E_KEEP_DATA      = 1 để giữ lại dữ liệu test sau khi chạy
    E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD (mặc định tài khoản seed)
"""

from __future__ import annotations

import http.cookiejar
import json
import os
import random
import string
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except AttributeError:
    pass

API_BASE = os.getenv("E2E_API_BASE", "http://localhost:5000/api").rstrip("/")
FRONTEND_URL = os.getenv("E2E_FRONTEND_URL", "http://localhost:5173").rstrip("/")
SKIP_FRONTEND = os.getenv("E2E_SKIP_FRONTEND", "0") == "1"
KEEP_DATA = os.getenv("E2E_KEEP_DATA", "0") == "1"
ADMIN_EMAIL = os.getenv("E2E_ADMIN_EMAIL", "admin@hust.edu.vn")
ADMIN_PASSWORD = os.getenv("E2E_ADMIN_PASSWORD", "123456")

passed = 0
failed = 0


def check(label: str, condition: bool, detail: str = "") -> None:
    global passed, failed
    if condition:
        passed += 1
        print(f"  PASS: {label}")
    else:
        failed += 1
        print(f"  FAIL: {label}" + (f" -> {detail}" if detail else ""))


class ApiClient:
    """HTTP client giữ cookie session và tự gắn X-CSRF-Token cho request ghi."""

    CSRF_EXEMPT = {"/auth/login", "/auth/register"}

    def __init__(self, base_url: str):
        self.base_url = base_url
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(self.jar)
        )
        self.csrf_token = ""

    def request(
        self,
        method: str,
        path: str,
        payload=None,
        *,
        csrf: bool = True,
        expect_status: int | None = None,
        extra_headers: dict | None = None,
    ):
        url = self.base_url + path
        data = None
        headers = {"Accept": "application/json"}
        if payload is not None:
            data = json.dumps(payload).encode("utf-8")
            headers["Content-Type"] = "application/json"
        if (
            csrf
            and method.upper() in {"POST", "PUT", "PATCH", "DELETE"}
            and path.split("?", 1)[0] not in self.CSRF_EXEMPT
            and self.csrf_token
        ):
            headers["X-CSRF-Token"] = self.csrf_token
        if extra_headers:
            headers.update(extra_headers)

        req = urllib.request.Request(
            url, data=data, headers=headers, method=method.upper()
        )
        try:
            with self.opener.open(req, timeout=20) as resp:
                status = resp.status
                raw = resp.read().decode("utf-8", errors="replace")
                resp_headers = dict(resp.headers.items())
        except urllib.error.HTTPError as err:
            status = err.code
            raw = err.read().decode("utf-8", errors="replace")
            resp_headers = dict(err.headers.items())

        try:
            body = json.loads(raw) if raw else None
        except json.JSONDecodeError:
            body = raw

        if expect_status is not None and status != expect_status:
            print(
                f"    [debug] {method} {path} expected {expect_status}, got {status}: {raw[:400]}"
            )
        return status, body, raw, resp_headers

    def login(self, email: str, password: str):
        status, body, raw, headers = self.request(
            "POST",
            "/auth/login",
            {"email": email, "password": password},
            csrf=False,
            expect_status=200,
            extra_headers={"Origin": FRONTEND_URL},
        )
        if status == 200 and isinstance(body, dict):
            self.csrf_token = body.get("csrf_token", "")
        return status, body, raw, headers


def wait_for_http(url: str, timeout: int = 30) -> bool:
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=3) as resp:
                if resp.status < 500:
                    return True
        except Exception:
            time.sleep(1)
    return False


def run() -> int:
    suffix = f"{int(time.time())}{random.randint(100, 999)}"
    teacher_email = f"e2e_teacher_{suffix}@hust.edu.vn"
    learner_email = f"e2e_learner_{suffix}@hust.edu.vn"
    password = "E2ePass123!"
    teacher_name = f"E2E Teacher {suffix}"
    learner_name = f"E2E Learner {suffix}"
    course_title = f"E2E T1.6 Course {suffix}"
    lecture_body = f"Noi dung bai giang E2E {suffix}"
    quiz_title = f"E2E Quiz {suffix}"

    admin = ApiClient(API_BASE)
    teacher = ApiClient(API_BASE)
    learner = ApiClient(API_BASE)

    course_id = None
    teacher_id = None
    learner_id = None

    try:
        # ---- [1] Hạ tầng Docker Compose ------------------------------------
        print("\n[1] Docker Compose services")
        ok = wait_for_http(f"{API_BASE}/health")
        check("Backend /api/health reachable", ok)
        status, body, raw, _ = admin.request("GET", "/health")
        check("GET /api/health -> 200", status == 200, raw[:200])
        check(
            "Health payload status=ok",
            isinstance(body, dict) and body.get("status") == "ok",
            str(body),
        )

        if not SKIP_FRONTEND:
            try:
                with urllib.request.urlopen(FRONTEND_URL + "/", timeout=15) as resp:
                    frontend_status = resp.status
                    frontend_html = resp.read().decode("utf-8", errors="replace")
            except Exception as exc:  # pragma: no cover - network environment
                frontend_status = 0
                frontend_html = str(exc)
            check("Frontend Vite reachable (HTTP 200)", frontend_status == 200, frontend_html[:200])
            check(
                "Frontend serves React entrypoint",
                isinstance(frontend_html, str) and 'id="root"' in frontend_html,
            )

        # ---- [2] Đăng ký & Admin nâng quyền Teacher ------------------------
        print("\n[2] Register + Admin promotes Learner -> Teacher")
        status, body, raw, _ = admin.request(
            "POST",
            "/auth/register",
            {"email": teacher_email, "password": password, "full_name": teacher_name},
            csrf=False,
        )
        check(
            "Register teacher-candidate -> 201 role=learner",
            status == 201 and body["user"]["role"] == "learner",
            raw[:300],
        )
        teacher_id = body["user"]["id"] if status == 201 else None

        status, body, raw, _ = admin.request(
            "POST",
            "/auth/register",
            {"email": learner_email, "password": password, "full_name": learner_name},
            csrf=False,
        )
        check(
            "Register learner -> 201 role=learner",
            status == 201 and body["user"]["role"] == "learner",
            raw[:300],
        )
        learner_id = body["user"]["id"] if status == 201 else None

        status, body, raw, _ = admin.request(
            "POST",
            "/auth/register",
            {"email": learner_email, "password": password, "full_name": learner_name},
            csrf=False,
        )
        check("Duplicate email -> 409", status == 409, raw[:300])

        status, body, raw, _ = admin.login(ADMIN_EMAIL, ADMIN_PASSWORD)
        check(
            "Admin login -> 200 role=admin",
            status == 200 and body["user"]["role"] == "admin",
            raw[:300],
        )

        status, body, raw, headers = admin.request(
            "POST",
            "/admin/courses",
            {"title": "CSRF should block", "teacher_ids": []},
            csrf=False,
        )
        check(
            "Admin write without CSRF token -> 403 CSRF_ERROR",
            status == 403 and body["error"]["code"] == "CSRF_ERROR",
            raw[:300],
        )

        status, body, raw, _ = admin.request(
            "GET", f"/admin/users?q={urllib.parse.quote(teacher_email)}"
        )
        users = body.get("users", []) if isinstance(body, dict) else []
        check(
            "Admin search finds newly registered teacher",
            status == 200 and any(u["email"] == teacher_email for u in users),
            raw[:300],
        )

        status, body, raw, _ = admin.request(
            "PATCH",
            f"/admin/users/{teacher_id}/role",
            {"role": "teacher"},
        )
        check(
            "Admin PATCH role learner -> teacher",
            status == 200 and body["user"]["role"] == "teacher",
            raw[:300],
        )

        status, body, raw, _ = admin.request(
            "POST",
            "/admin/courses",
            {
                "title": course_title,
                "description": "Khoa hoc E2E cho T1.6",
                "teacher_ids": [teacher_id],
            },
        )
        course_id = body.get("course", {}).get("id") if isinstance(body, dict) else None
        teachers = body.get("course", {}).get("teachers", []) if isinstance(body, dict) else []
        check(
            "Admin POST /admin/courses -> 201 & assigns Teacher",
            status == 201
            and course_id is not None
            and any(t["id"] == teacher_id for t in teachers),
            raw[:400],
        )

        status, body, raw, _ = admin.request("GET", "/admin/overview")
        check("Admin GET /admin/overview -> 200", status == 200, raw[:300])

        # ---- [3] Teacher chuẩn bị nội dung khóa học -----------------------
        print("\n[3] Teacher creates lecture & quiz in assigned course")
        status, body, raw, _ = teacher.login(teacher_email, password)
        check(
            "Teacher login -> 200 role=teacher",
            status == 200 and body["user"]["role"] == "teacher",
            raw[:300],
        )

        status, body, raw, _ = teacher.request("GET", "/courses")
        courses = body.get("courses", []) if isinstance(body, dict) else []
        check(
            "Teacher sees assigned course in GET /courses",
            status == 200 and any(c["id"] == course_id for c in courses),
            raw[:400],
        )

        # Khóa seed #1 không được gán cho Teacher mới -> phải bị chặn 403.
        status, body, raw, _ = teacher.request("GET", "/courses/1")
        check(
            "Teacher blocked (403) on unassigned seed course",
            status == 403,
            raw[:300],
        )

        status, body, raw, _ = teacher.request(
            "POST",
            f"/courses/{course_id}/lectures",
            {
                "title": "Bai giang E2E T1.6",
                "content_type": "article",
                "body": lecture_body,
                "chapter": "Chuong 1",
            },
        )
        lecture_id = body.get("lecture", {}).get("id") if isinstance(body, dict) else None
        check(
            "Teacher POST lecture -> 201",
            status == 201 and lecture_id is not None,
            raw[:400],
        )

        quiz_payload = {
            "title": quiz_title,
            "duration_minutes": 10,
            "chapter": "Chuong 1",
            "questions": [
                {
                    "question_text": "2 + 2 = ?",
                    "options": ["3", "4", "5"],
                    "correct_index": 1,
                },
                {
                    "question_text": "HTTP status nao la Forbidden?",
                    "options": ["401", "403"],
                    "correct_index": 1,
                },
            ],
        }
        status, body, raw, _ = teacher.request(
            "POST", f"/courses/{course_id}/quizzes", quiz_payload
        )
        quiz = body.get("quiz", {}) if isinstance(body, dict) else {}
        quiz_id = quiz.get("id")
        question_ids = [q["id"] for q in quiz.get("questions", [])]
        check(
            "Teacher POST quiz -> 201 with 2 questions",
            status == 201 and quiz_id is not None and len(question_ids) == 2,
            raw[:400],
        )

        # ---- [4] Learner xin vào lớp, bị chặn trước khi duyệt -------------
        print("\n[4] Learner enroll request & pending access control")
        status, body, raw, _ = learner.login(learner_email, password)
        check(
            "Learner login -> 200 role=learner",
            status == 200 and body["user"]["role"] == "learner",
            raw[:300],
        )

        status, body, raw, _ = learner.request("GET", "/courses")
        courses = body.get("courses", []) if isinstance(body, dict) else []
        target = next((c for c in courses if c["id"] == course_id), None)
        check(
            "Learner sees course with is_enrolled=false",
            status == 200 and target is not None and target["is_enrolled"] is False,
            raw[:400],
        )

        status, body, raw, _ = learner.request("GET", f"/courses/{course_id}")
        lectures = body.get("lectures", []) if isinstance(body, dict) else []
        check(
            "Unenrolled Learner sees lecture metadata but content hidden",
            status == 200
            and any(l["id"] == lecture_id for l in lectures)
            and all(l.get("body", "") == "" and l.get("content_url", "") == "" for l in lectures),
            raw[:400],
        )

        status, body, raw, _ = learner.request("GET", f"/courses/{course_id}/lectures")
        check("Unenrolled Learner GET /lectures -> 403", status == 403, raw[:300])

        status, body, raw, _ = learner.request(
            "POST", f"/courses/{course_id}/enroll", {}
        )
        check(
            "Learner POST /enroll -> 201 is_pending=true",
            status == 201
            and body.get("is_pending") is True
            and body.get("is_enrolled") is False,
            raw[:300],
        )

        status, body, raw, _ = learner.request(
            "POST", f"/courses/{course_id}/enroll", {}
        )
        check(
            "Repeat enroll while pending -> 200 idempotent",
            status == 200 and body.get("is_pending") is True,
            raw[:300],
        )

        status, body, raw, _ = learner.request("GET", f"/courses/{course_id}/lectures")
        check("Pending Learner still blocked from lectures -> 403", status == 403, raw[:300])

        # ---- [5] Teacher duyệt, Learner học & làm quiz ---------------------
        print("\n[5] Teacher approves enrollment; Learner learns & takes quiz")
        status, body, raw, _ = teacher.request("GET", f"/courses/{course_id}")
        pending = body.get("pending_students", []) if isinstance(body, dict) else []
        check(
            "Teacher sees Learner in pending_students",
            status == 200 and any(s["id"] == learner_id for s in pending),
            raw[:400],
        )

        status, body, raw, _ = teacher.request(
            "POST",
            f"/courses/{course_id}/enrollment-requests/{learner_id}/approve",
            {},
        )
        check(
            "Teacher approves enrollment -> 200 is_enrolled=true",
            status == 200 and body.get("is_enrolled") is True,
            raw[:300],
        )

        status, body, raw, _ = learner.request("GET", f"/courses/{course_id}")
        course_summary = body.get("course", {}) if isinstance(body, dict) else {}
        lectures = body.get("lectures", []) if isinstance(body, dict) else []
        check(
            "Approved Learner sees is_enrolled=true and full lecture content",
            status == 200
            and course_summary.get("is_enrolled") is True
            and any(
                l["id"] == lecture_id and l.get("body") == lecture_body
                for l in lectures
            ),
            raw[:400],
        )

        status, body, raw, _ = learner.request("GET", f"/courses/{course_id}/lectures")
        lectures = body.get("lectures", []) if isinstance(body, dict) else []
        check(
            "Enrolled Learner GET /lectures -> 200",
            status == 200 and any(l["id"] == lecture_id for l in lectures),
            raw[:300],
        )

        # Server-side study timer: chưa đủ thời gian tối thiểu thì không thể hoàn thành.
        status, body, raw, _ = learner.request(
            "POST", f"/lectures/{lecture_id}/complete", {}
        )
        check(
            "Learner complete blocked with 409 STUDY_TIME_INSUFFICIENT before min study time",
            status == 409
            and isinstance(body, dict)
            and body.get("error", {}).get("code") == "STUDY_TIME_INSUFFICIENT",
            raw[:300],
        )

        status, body, raw, _ = learner.request(
            "POST", f"/lectures/{lecture_id}/heartbeat", {"elapsed_delta": 0}
        )
        check(
            "Learner heartbeat starts study timer -> 200",
            status == 200
            and isinstance(body, dict)
            and body.get("lecture_id") == lecture_id
            and body.get("required_seconds", 0) >= 0,
            raw[:300],
        )

        status, body, raw, _ = learner.request(
            "POST", f"/lectures/{lecture_id}/heartbeat", {"elapsed_delta": 5}
        )
        check(
            "Learner heartbeat increments server-side elapsed_seconds",
            status == 200
            and isinstance(body, dict)
            and body.get("elapsed_seconds", 0) >= 1,
            raw[:300],
        )

        # Sau heartbeat ngắn vẫn phải bị chặn hoàn thành (không bypass timer).
        status, body, raw, _ = learner.request(
            "POST", f"/lectures/{lecture_id}/complete", {}
        )
        check(
            "Learner still cannot complete lecture after short heartbeat",
            status == 409
            and isinstance(body, dict)
            and body.get("error", {}).get("code") == "STUDY_TIME_INSUFFICIENT",
            raw[:300],
        )

        status, body, raw, _ = learner.request("GET", f"/quizzes/{quiz_id}")
        quiz_for_learner = body.get("quiz", {}) if isinstance(body, dict) else {}
        check(
            "Enrolled Learner GET quiz -> 200 without correct_index",
            status == 200
            and len(quiz_for_learner.get("questions", [])) == 2
            and "correct_index" not in raw,
            raw[:400],
        )

        status, body, raw, _ = learner.request(
            "POST", f"/quizzes/{quiz_id}/start", {}
        )
        attempt_id = body.get("attempt_id") if isinstance(body, dict) else None
        check(
            "Learner POST /quizzes/<id>/start -> 201/200 with attempt_id",
            status in (200, 201) and attempt_id is not None,
            raw[:300],
        )

        status, body, raw, _ = learner.request(
            "POST",
            f"/quizzes/{quiz_id}/attempts",
            {
                "attempt_id": attempt_id,
                "answers": [
                    {"question_id": question_ids[0], "selected_index": 1},
                    {"question_id": question_ids[1], "selected_index": 1},
                ],
            },
        )
        check(
            "Learner submits quiz -> 201 score=2/2",
            status == 201
            and body.get("score") == 2
            and body.get("max_score") == 2,
            raw[:300],
        )

        status, body, raw, _ = learner.request("GET", f"/quizzes/{quiz_id}/results")
        results = body.get("results", []) if isinstance(body, dict) else []
        check(
            "Learner sees own result score=2",
            status == 200
            and any(r.get("attempt_id") == attempt_id and r.get("score") == 2 for r in results),
            raw[:400],
        )

        status, body, raw, _ = learner.request(
            "GET", f"/quizzes/{quiz_id}/attempts/{attempt_id}"
        )
        attempt = body.get("attempt", {}) if isinstance(body, dict) else {}
        check(
            "Learner views attempt review -> 200 score=2",
            status == 200 and attempt.get("score") == 2,
            raw[:300],
        )

        # ---- [6] Teacher/Admin đối chiếu kết quả & audit log --------------
        print("\n[6] Teacher/Admin verify results, progress & audit logs")
        status, body, raw, _ = teacher.request("GET", f"/quizzes/{quiz_id}/results")
        results = body.get("results", []) if isinstance(body, dict) else []
        check(
            "Teacher sees class result with learner name and score=2",
            status == 200
            and any(
                r.get("user_id") == learner_id
                and r.get("student_name") == learner_name
                and r.get("score") == 2
                for r in results
            ),
            raw[:400],
        )

        status, body, raw, _ = teacher.request("GET", f"/courses/{course_id}")
        students = body.get("students", []) if isinstance(body, dict) else []
        check(
            "Teacher course detail shows Learner quiz progress 1/1 avg=100",
            status == 200
            and any(
                s.get("id") == learner_id
                and s.get("completed_quizzes") == 1
                and s.get("total_quizzes") == 1
                and s.get("avg_score") == 100.0
                for s in students
            ),
            raw[:500],
        )

        status, body, raw, _ = admin.request("GET", "/admin/logs?limit=100")
        logs = body.get("logs", []) if isinstance(body, dict) else []
        actions = {log.get("action") for log in logs}
        check(
            "Admin audit logs contain role change & course creation",
            status == 200
            and f"CHANGE_ROLE:learner->teacher" in actions
            and "CREATE_COURSE" in actions,
            raw[:400],
        )

        status, body, raw, _ = learner.request("POST", "/auth/logout", {})
        check("Learner logout with CSRF -> 200", status == 200, raw[:200])
        status, body, raw, _ = learner.request("GET", "/auth/me")
        check("Session invalid after logout -> 401", status == 401, raw[:200])

    finally:
        if not KEEP_DATA and course_id is not None or (not KEEP_DATA and teacher_id is not None):
            print("\n[Cleanup] Removing E2E data (set E2E_KEEP_DATA=1 to keep)")
            try:
                if admin.csrf_token and course_id is not None:
                    status, _, raw, _ = admin.request(
                        "DELETE", f"/admin/courses/{course_id}"
                    )
                    print(f"  cleanup course #{course_id}: HTTP {status}")
                for uid in (learner_id, teacher_id):
                    if admin.csrf_token and uid is not None:
                        status, _, raw, _ = admin.request(
                            "DELETE", f"/admin/users/{uid}"
                        )
                        print(f"  cleanup user #{uid}: HTTP {status}")
            except Exception as exc:
                print(f"  cleanup warning: {exc}")

    print("\n" + "=" * 52)
    print(f"  PASSED: {passed}  |  FAILED: {failed}")
    print("=" * 52)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(run())
