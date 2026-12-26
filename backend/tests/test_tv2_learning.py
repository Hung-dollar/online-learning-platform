"""Comprehensive automated tests for TV2 (T2.1-T2.6) with in-memory SQLite."""

import importlib.util
import os
import sys

# Force SQLite in-memory so no Postgres needed
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["SECRET_KEY"] = "test-secret"

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from werkzeug.security import generate_password_hash

from app import create_app
from app.auth.models import User
from app.core.database import db

app = create_app()

passed = 0
failed = 0


def check(label, condition):
    global passed, failed
    if condition:
        passed += 1
        print(f"  PASS: {label}")
    else:
        failed += 1
        print(f"  FAIL: {label}")


def check_d8_error(label, response, expected_status, expected_code=None):
    is_json = response.content_type.startswith("application/json")
    body = response.get_json(silent=True) or {}
    err = body.get("error") if isinstance(body, dict) else None
    ok = (
        response.status_code == expected_status
        and is_json
        and isinstance(err, dict)
        and "code" in err
        and "message" in err
        and "details" in err
        and (expected_code is None or err.get("code") == expected_code)
    )
    check(label, ok)


def register_and_login(email, password, full_name):
    client = app.test_client()
    reg = client.post(
        "/api/auth/register",
        json={"email": email, "password": password, "full_name": full_name},
    )
    assert reg.status_code == 201, f"Failed to register {email}: {reg.data}"
    login = client.post(
        "/api/auth/login",
        json={"email": email, "password": password},
    )
    assert login.status_code == 200, f"Failed to login {email}: {login.data}"
    body = login.get_json()
    return client, body["user"]["id"], body["csrf_token"]


def login_existing(email, password):
    client = app.test_client()
    login = client.post(
        "/api/auth/login",
        json={"email": email, "password": password},
    )
    assert login.status_code == 200, f"Failed to login {email}: {login.data}"
    body = login.get_json()
    return client, body["user"]["id"], body["csrf_token"]


with app.app_context():
    db.create_all()

    # ---- [1] Setup Users & Courses ------------------------------------------
    print("\n[1] Setup users, roles, and courses")
    admin = User(
        email="admin@tv2.test",
        password_hash=generate_password_hash("adminpass"),
        full_name="Admin User",
        role="admin",
    )
    db.session.add(admin)
    db.session.commit()

    admin_client, admin_id, admin_csrf = login_existing(
        "admin@tv2.test", "adminpass"
    )
    _, t1_id, _ = register_and_login("t1@tv2.test", "pass123", "Teacher One")
    _, t2_id, _ = register_and_login("t2@tv2.test", "pass123", "Teacher Two")
    l1_client, l1_id, l1_csrf = register_and_login(
        "l1@tv2.test", "pass123", "Learner One"
    )
    l2_client, l2_id, l2_csrf = register_and_login(
        "l2@tv2.test", "pass123", "Learner Two"
    )

    # Admin promotes Teacher One & Teacher Two
    r = admin_client.patch(
        f"/api/admin/users/{t1_id}/role",
        json={"role": "teacher"},
        headers={"X-CSRF-Token": admin_csrf},
    )
    check("Promote Teacher 1 -> 200", r.status_code == 200)
    r = admin_client.patch(
        f"/api/admin/users/{t2_id}/role",
        json={"role": "teacher"},
        headers={"X-CSRF-Token": admin_csrf},
    )
    check("Promote Teacher 2 -> 200", r.status_code == 200)

    # Re-login teachers to obtain active teacher sessions
    t1_client, _, t1_csrf = login_existing("t1@tv2.test", "pass123")
    t2_client, _, t2_csrf = login_existing("t2@tv2.test", "pass123")

    # Admin creates Course 1 (Teacher 1) & Course 2 (Teacher 2)
    r1 = admin_client.post(
        "/api/admin/courses",
        json={
            "title": "Web Engineering IT4409",
            "description": "Flask & React",
            "teacher_ids": [t1_id],
        },
        headers={"X-CSRF-Token": admin_csrf},
    )
    r2 = admin_client.post(
        "/api/admin/courses",
        json={
            "title": "Database Systems",
            "description": "PostgreSQL",
            "teacher_ids": [t2_id],
        },
        headers={"X-CSRF-Token": admin_csrf},
    )
    check("Create Course 1 & 2 -> 201", r1.status_code == 201 and r2.status_code == 201)
    course1_id = r1.get_json()["course"]["id"]
    course2_id = r2.get_json()["course"]["id"]

    # ---- [2] Lectures CRUD & Scope Security ----------------------------------
    print("\n[2] Lectures CRUD, URL validation & Course Scope security")
    r = t1_client.post(
        f"/api/courses/{course1_id}/lectures",
        json={
            "title": "Lesson 2: CSRF & Session",
            "content_type": "video",
            "content_url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
            "body": "Secret video notes",
            "order_index": 2,
        },
        headers={"X-CSRF-Token": t1_csrf},
    )
    check("Teacher 1 creates video lecture -> 201", r.status_code == 201)
    lec_video_id = r.get_json()["lecture"]["id"]

    r = t1_client.post(
        f"/api/courses/{course1_id}/lectures",
        json={
            "title": "Lesson 1: Intro Article",
            "content_type": "article",
            "body": "Confidential article content",
            "order_index": 1,
        },
        headers={"X-CSRF-Token": t1_csrf},
    )
    check("Teacher 1 creates article lecture -> 201", r.status_code == 201)
    lec_article_id = r.get_json()["lecture"]["id"]

    # Auto-increment order_index
    r = t1_client.post(
        f"/api/courses/{course1_id}/lectures",
        json={"title": "Lesson 3: Temp Lecture", "content_type": "article"},
        headers={"X-CSRF-Token": t1_csrf},
    )
    check(
        "Auto order_index increments to 3",
        r.status_code == 201 and r.get_json()["lecture"]["order_index"] == 3,
    )
    lec_temp_id = r.get_json()["lecture"]["id"]

    # Invalid URL (XSS javascript:) & missing video URL
    r = t1_client.post(
        f"/api/courses/{course1_id}/lectures",
        json={
            "title": "Bad XSS Video",
            "content_type": "video",
            "content_url": "javascript:alert(1)",
        },
        headers={"X-CSRF-Token": t1_csrf},
    )
    check_d8_error("Reject javascript: video URL -> 400 D8", r, 400, "BAD_REQUEST")

    r = t1_client.post(
        f"/api/courses/{course1_id}/lectures",
        json={"title": "Empty URL Video", "content_type": "video", "content_url": ""},
        headers={"X-CSRF-Token": t1_csrf},
    )
    check_d8_error("Reject empty video URL -> 400 D8", r, 400, "BAD_REQUEST")

    r = t1_client.post(
        f"/api/courses/{course1_id}/lectures",
        json={"title": "Unicode Order", "content_type": "article", "order_index": "²"},
        headers={"X-CSRF-Token": t1_csrf},
    )
    check_d8_error("Reject Unicode superscript order_index -> 400 D8", r, 400, "BAD_REQUEST")

    # Teacher 2 (unassigned) blocked on Course 1 & Lecture IDOR
    r = t2_client.post(
        f"/api/courses/{course1_id}/lectures",
        json={"title": "Hack Lecture", "content_type": "article"},
        headers={"X-CSRF-Token": t2_csrf},
    )
    check_d8_error("Teacher 2 POST lecture on Course 1 -> 403", r, 403, "FORBIDDEN")

    r = t2_client.put(
        f"/api/lectures/{lec_article_id}",
        json={"title": "Hijacked Title"},
        headers={"X-CSRF-Token": t2_csrf},
    )
    check_d8_error("Teacher 2 PUT lecture (IDOR) -> 403", r, 403, "FORBIDDEN")

    r = t2_client.delete(
        f"/api/lectures/{lec_article_id}",
        headers={"X-CSRF-Token": t2_csrf},
    )
    check_d8_error("Teacher 2 DELETE lecture (IDOR) -> 403", r, 403, "FORBIDDEN")

    # Learner 1 cannot create/edit/delete lectures
    r = l1_client.post(
        f"/api/courses/{course1_id}/lectures",
        json={"title": "Learner Lecture", "content_type": "article"},
        headers={"X-CSRF-Token": l1_csrf},
    )
    check_d8_error("Learner POST lecture -> 403", r, 403, "FORBIDDEN")
    r = l1_client.put(
        f"/api/lectures/{lec_article_id}",
        json={"title": "Learner Edit"},
        headers={"X-CSRF-Token": l1_csrf},
    )
    check_d8_error("Learner PUT lecture -> 403", r, 403, "FORBIDDEN")
    r = l1_client.delete(
        f"/api/lectures/{lec_article_id}",
        headers={"X-CSRF-Token": l1_csrf},
    )
    check_d8_error("Learner DELETE lecture -> 403", r, 403, "FORBIDDEN")

    # Teacher 1 updates and deletes temp lecture
    r = t1_client.put(
        f"/api/lectures/{lec_temp_id}",
        json={"title": "Lesson 3: Updated", "body": "Updated body"},
        headers={"X-CSRF-Token": t1_csrf},
    )
    check(
        "Teacher 1 PUT lecture -> 200",
        r.status_code == 200 and r.get_json()["lecture"]["title"] == "Lesson 3: Updated",
    )
    r = t1_client.delete(
        f"/api/lectures/{lec_temp_id}",
        headers={"X-CSRF-Token": t1_csrf},
    )
    check("Teacher 1 DELETE lecture -> 200", r.status_code == 200)

    # Verify lecture sorting (order_index 1 before 2) for Teacher 1
    r = t1_client.get(f"/api/courses/{course1_id}/lectures")
    lecs = r.get_json()["lectures"]
    check(
        "GET lectures sorted by order_index ASC",
        r.status_code == 200
        and len(lecs) == 2
        and lecs[0]["id"] == lec_article_id
        and lecs[1]["id"] == lec_video_id,
    )

    # ---- [3] Courses Listing, Detail Content Hiding & Enrollment --------------
    print("\n[3] Courses listing, unenrolled content protection & enrollment")
    anon_client = app.test_client()
    r = anon_client.get("/api/courses")
    check_d8_error("Unauthenticated GET /api/courses -> 401", r, 401, "UNAUTHORIZED")

    r = t1_client.get("/api/courses")
    t1_courses = r.get_json()["courses"]
    check(
        "Teacher 1 sees ONLY assigned Course 1",
        r.status_code == 200
        and len(t1_courses) == 1
        and t1_courses[0]["id"] == course1_id
        and t1_courses[0]["lecture_count"] == 2,
    )

    r = t1_client.get(f"/api/courses/{course2_id}")
    check_d8_error("Teacher 1 GET unassigned Course 2 -> 403", r, 403, "FORBIDDEN")

    r = l1_client.get("/api/courses")
    l1_courses = r.get_json()["courses"]
    check(
        "Learner 1 sees both courses with is_enrolled=False",
        r.status_code == 200
        and len(l1_courses) == 2
        and all(c["is_enrolled"] is False for c in l1_courses),
    )

    # Unenrolled Learner 1 gets Course 1 detail: lectures metadata ok, body/url hidden!
    r = l1_client.get(f"/api/courses/{course1_id}")
    c1_detail = r.get_json()
    check(
        "Unenrolled Learner 1 GET course detail -> 200 without students",
        r.status_code == 200 and "students" not in c1_detail,
    )
    check(
        "Unenrolled Learner 1 cannot leak lecture body or content_url",
        len(c1_detail["lectures"]) == 2
        and all(l["body"] == "" and l["content_url"] == "" for l in c1_detail["lectures"]),
    )
    r = l2_client.get(f"/api/courses/{course1_id}/lectures")
    check_d8_error("Unenrolled Learner 2 GET /lectures -> 403", r, 403, "FORBIDDEN")

    # Teacher cannot enroll
    r = t1_client.post(
        f"/api/courses/{course1_id}/enroll",
        headers={"X-CSRF-Token": t1_csrf},
    )
    check_d8_error("Teacher POST /enroll -> 403", r, 403, "FORBIDDEN")

    # CSRF required on enroll
    r = l1_client.post(f"/api/courses/{course1_id}/enroll")
    check_d8_error("Enroll without CSRF -> 403", r, 403, "CSRF_ERROR")

    # Learner 1 requests enrollment (201 pending), repeat while pending is idempotent (200)
    r = l1_client.post(
        f"/api/courses/{course1_id}/enroll",
        json={},
        headers={"X-CSRF-Token": l1_csrf},
    )
    check(
        "Learner 1 enroll request -> 201 & is_pending=True, is_enrolled=False",
        r.status_code == 201
        and r.get_json()["is_enrolled"] is False
        and r.get_json()["is_pending"] is True,
    )
    r = l1_client.post(
        f"/api/courses/{course1_id}/enroll",
        json={},
        headers={"X-CSRF-Token": l1_csrf},
    )
    check(
        "Learner 1 repeat enroll while pending -> 200 idempotent",
        r.status_code == 200
        and r.get_json()["is_enrolled"] is False
        and r.get_json()["is_pending"] is True,
    )

    # While pending, Learner 1 still cannot access lecture content
    r = l1_client.get(f"/api/courses/{course1_id}/lectures")
    check_d8_error("Pending Learner 1 GET /lectures -> 403", r, 403, "FORBIDDEN")

    # Assigned Teacher 1 sees Learner 1 in pending_students
    r = t1_client.get(f"/api/courses/{course1_id}")
    pending_ids = [s["id"] for s in r.get_json().get("pending_students", [])]
    check(
        "Teacher 1 sees Learner 1 in pending_students",
        r.status_code == 200 and l1_id in pending_ids,
    )

    # Security checks on enrollment review endpoint
    r = t2_client.post(
        f"/api/courses/{course1_id}/enrollment-requests/{l1_id}/approve",
        headers={"X-CSRF-Token": t2_csrf},
    )
    check_d8_error("Unassigned Teacher 2 approve -> 403", r, 403, "FORBIDDEN")

    r = l1_client.post(
        f"/api/courses/{course1_id}/enrollment-requests/{l1_id}/approve",
        headers={"X-CSRF-Token": l1_csrf},
    )
    check_d8_error("Learner self-approve -> 403", r, 403, "FORBIDDEN")

    r = t1_client.post(
        f"/api/courses/{course1_id}/enrollment-requests/{l1_id}/invalid",
        headers={"X-CSRF-Token": t1_csrf},
    )
    check_d8_error("Teacher 1 invalid decision -> 400", r, 400, "VALIDATION_ERROR")

    # Teacher 1 rejects Learner 1, then re-reviewing returns 404
    r = t1_client.post(
        f"/api/courses/{course1_id}/enrollment-requests/{l1_id}/reject",
        headers={"X-CSRF-Token": t1_csrf},
    )
    check(
        "Teacher 1 rejects Learner 1 -> 200 & is_enrolled=False",
        r.status_code == 200 and r.get_json()["is_enrolled"] is False,
    )
    r = t1_client.post(
        f"/api/courses/{course1_id}/enrollment-requests/{l1_id}/reject",
        headers={"X-CSRF-Token": t1_csrf},
    )
    check_d8_error("Review already handled request -> 404", r, 404, "NOT_FOUND")

    # Learner 1 re-requests and Teacher 1 approves
    r = l1_client.post(
        f"/api/courses/{course1_id}/enroll",
        json={},
        headers={"X-CSRF-Token": l1_csrf},
    )
    check("Learner 1 re-requests after reject -> 201", r.status_code == 201)

    r = t1_client.post(
        f"/api/courses/{course1_id}/enrollment-requests/{l1_id}/approve",
        headers={"X-CSRF-Token": t1_csrf},
    )
    check(
        "Teacher 1 approves Learner 1 -> 200 & is_enrolled=True",
        r.status_code == 200 and r.get_json()["is_enrolled"] is True,
    )

    r = l1_client.post(
        f"/api/courses/{course1_id}/enroll",
        json={},
        headers={"X-CSRF-Token": l1_csrf},
    )
    check(
        "Approved Learner 1 repeat enroll -> 200 & is_enrolled=True, is_pending=False",
        r.status_code == 200
        and r.get_json()["is_enrolled"] is True
        and r.get_json()["is_pending"] is False,
    )

    # Enrolled Learner 1 now sees full lecture content
    r = l1_client.get(f"/api/courses/{course1_id}")
    c1_enrolled = r.get_json()
    check(
        "Enrolled Learner 1 sees full lecture body & content_url",
        c1_enrolled["course"]["is_enrolled"] is True
        and c1_enrolled["lectures"][0]["body"] == "Confidential article content"
        and c1_enrolled["lectures"][1]["content_url"].startswith("https://"),
    )
    r = l1_client.get(f"/api/courses/{course1_id}/lectures")
    check("Enrolled Learner 1 GET /lectures -> 200", r.status_code == 200)

    # ---- [4] Quizzes Creation, Answer Hiding, Grading & Anti-Cheat -----------
    print("\n[4] Quizzes creation, validation, answer hiding & server grading")
    quiz_payload = {
        "title": "Midterm Quiz",
        "duration_minutes": 20,
        "questions": [
            {
                "question_text": "What does HttpOnly prevent?",
                "options": ["XSS cookie theft", "SQLi", "CSS bug", "DNS"],
                "correct_index": 0,
            },
            {
                "question_text": "Which HTTP status is Forbidden?",
                "options": ["400", "401", "403", "404"],
                "correct_index": 2,
            },
            {
                "question_text": "Which header protects CSRF?",
                "options": ["Authorization", "X-CSRF-Token", "Host", "Accept"],
                "correct_index": 1,
            },
        ],
    }

    # Validation checks
    r = t1_client.post(
        f"/api/courses/{course1_id}/quizzes",
        json={"title": "Empty", "duration_minutes": 10, "questions": []},
        headers={"X-CSRF-Token": t1_csrf},
    )
    check_d8_error("Reject empty questions -> 400", r, 400, "BAD_REQUEST")

    r = t1_client.post(
        f"/api/courses/{course1_id}/quizzes",
        json={
            "title": "Bad Index",
            "duration_minutes": 10,
            "questions": [
                {"question_text": "Q1", "options": ["A", "B"], "correct_index": 5}
            ],
        },
        headers={"X-CSRF-Token": t1_csrf},
    )
    check_d8_error("Reject out-of-range correct_index -> 400", r, 400, "BAD_REQUEST")

    r = t1_client.post(
        f"/api/courses/{course1_id}/quizzes",
        json={
            "title": "Bool Duration",
            "duration_minutes": True,
            "questions": [
                {"question_text": "Q1", "options": ["A", "B"], "correct_index": 0}
            ],
        },
        headers={"X-CSRF-Token": t1_csrf},
    )
    check_d8_error("Reject boolean duration_minutes -> 400", r, 400, "BAD_REQUEST")

    r = t1_client.post(
        f"/api/courses/{course1_id}/quizzes",
        json={
            "title": "Unicode Duration",
            "duration_minutes": "²",
            "questions": [
                {"question_text": "Q1", "options": ["A", "B"], "correct_index": 0}
            ],
        },
        headers={"X-CSRF-Token": t1_csrf},
    )
    check_d8_error("Reject Unicode superscript duration_minutes -> 400", r, 400, "BAD_REQUEST")

    # Teacher 2 cannot create quiz on Course 1
    r = t2_client.post(
        f"/api/courses/{course1_id}/quizzes",
        json=quiz_payload,
        headers={"X-CSRF-Token": t2_csrf},
    )
    check_d8_error("Teacher 2 POST quiz on Course 1 -> 403", r, 403, "FORBIDDEN")

    # Teacher 1 creates valid quiz
    r = t1_client.post(
        f"/api/courses/{course1_id}/quizzes",
        json=quiz_payload,
        headers={"X-CSRF-Token": t1_csrf},
    )
    check(
        "Teacher 1 creates quiz -> 201 with correct_index",
        r.status_code == 201
        and len(r.get_json()["quiz"]["questions"]) == 3
        and "correct_index" in r.get_json()["quiz"]["questions"][0],
    )
    quiz_id = r.get_json()["quiz"]["id"]
    q_ids = [q["id"] for q in r.get_json()["quiz"]["questions"]]

    # Unenrolled Learner 2 blocked from viewing quiz
    r = l2_client.get(f"/api/quizzes/{quiz_id}")
    check_d8_error("Unenrolled Learner 2 GET quiz -> 403", r, 403, "FORBIDDEN")

    # Enrolled Learner 1 gets quiz WITHOUT correct_index
    r = l1_client.get(f"/api/quizzes/{quiz_id}")
    raw_text = r.get_data(as_text=True)
    check(
        "Enrolled Learner 1 GET quiz -> 200 and NO correct_index anywhere in payload",
        r.status_code == 200 and "correct_index" not in raw_text,
    )

    # Teacher 1 sees correct_index, Teacher 2 is blocked
    r = t1_client.get(f"/api/quizzes/{quiz_id}")
    check(
        "Assigned Teacher 1 GET quiz -> 200 with correct_index",
        r.status_code == 200 and "correct_index" in r.get_json()["quiz"]["questions"][0],
    )
    r = t2_client.get(f"/api/quizzes/{quiz_id}")
    check_d8_error("Unassigned Teacher 2 GET quiz -> 403", r, 403, "FORBIDDEN")

    # Submission access control
    r = l2_client.post(
        f"/api/quizzes/{quiz_id}/attempts",
        json={"answers": []},
        headers={"X-CSRF-Token": l2_csrf},
    )
    check_d8_error("Unenrolled Learner 2 POST attempt -> 403", r, 403, "FORBIDDEN")

    r = t1_client.post(
        f"/api/quizzes/{quiz_id}/attempts",
        json={"answers": []},
        headers={"X-CSRF-Token": t1_csrf},
    )
    check_d8_error("Teacher POST attempt -> 403", r, 403, "FORBIDDEN")

    # Attempt 1: 2 right, 1 wrong -> 2 / 3
    r = l1_client.post(
        f"/api/quizzes/{quiz_id}/attempts",
        json={
            "answers": [
                {"question_id": q_ids[0], "selected_index": 0},
                {"question_id": q_ids[1], "selected_index": 2},
                {"question_id": q_ids[2], "selected_index": 0},
            ]
        },
        headers={"X-CSRF-Token": l1_csrf},
    )
    res1 = r.get_json()
    check(
        "Learner 1 attempt 1 graded 2/3 -> 201",
        r.status_code == 201
        and res1["score"] == 2
        and res1["max_score"] == 3
        and "submitted_at" in res1,
    )

    # Attempt 2 (Anti-cheat): duplicate correct question_id 5x + unknown question_id
    r = l1_client.post(
        f"/api/quizzes/{quiz_id}/attempts",
        json={
            "answers": [
                {"question_id": q_ids[0], "selected_index": 0},
                {"question_id": q_ids[0], "selected_index": 0},
                {"question_id": q_ids[0], "selected_index": 0},
                {"question_id": q_ids[0], "selected_index": 0},
                {"question_id": q_ids[0], "selected_index": 0},
                {"question_id": 99999, "selected_index": 0},
            ]
        },
        headers={"X-CSRF-Token": l1_csrf},
    )
    res2 = r.get_json()
    check(
        "Anti-cheat deduplicates duplicate question_id (score == 1, not 5)",
        r.status_code == 201 and res2["score"] == 1 and res2["max_score"] == 3,
    )

    # Attempt 3: empty answers (timer auto-submit) -> 0 / 3
    r = l1_client.post(
        f"/api/quizzes/{quiz_id}/attempts",
        json={"answers": []},
        headers={"X-CSRF-Token": l1_csrf},
    )
    res3 = r.get_json()
    check(
        "Empty answers auto-submit -> 201 & score 0/3",
        r.status_code == 201 and res3["score"] == 0 and res3["max_score"] == 3,
    )

    # ---- [5] Results Isolation & Teacher Student Progress --------------------
    print("\n[5] Quiz results isolation & Teacher student progress stats")
    # Learner 2 requests enrollment, Teacher 1 approves, then Learner 2 submits 3/3
    r_req = l2_client.post(
        f"/api/courses/{course1_id}/enroll",
        json={},
        headers={"X-CSRF-Token": l2_csrf},
    )
    r_app = t1_client.post(
        f"/api/courses/{course1_id}/enrollment-requests/{l2_id}/approve",
        headers={"X-CSRF-Token": t1_csrf},
    )
    check(
        "Learner 2 requested & approved by Teacher 1",
        r_req.status_code == 201 and r_app.status_code == 200,
    )
    r = l2_client.post(
        f"/api/quizzes/{quiz_id}/attempts",
        json={
            "answers": [
                {"question_id": q_ids[0], "selected_index": 0},
                {"question_id": q_ids[1], "selected_index": 2},
                {"question_id": q_ids[2], "selected_index": 1},
            ]
        },
        headers={"X-CSRF-Token": l2_csrf},
    )
    check("Learner 2 attempt graded 3/3 -> 201", r.status_code == 201 and r.get_json()["score"] == 3)

    # Learner 1 sees only own 3 attempts
    r = l1_client.get(f"/api/quizzes/{quiz_id}/results")
    l1_results = r.get_json()["results"]
    check(
        "Learner 1 results isolated to own 3 attempts (newest first)",
        r.status_code == 200
        and len(l1_results) == 3
        and all(item["user_id"] == l1_id for item in l1_results)
        and l1_results[0]["attempt_id"] == res3["attempt_id"],
    )

    # Teacher 1 sees all 4 attempts with student_name; Teacher 2 gets 403
    r = t1_client.get(f"/api/quizzes/{quiz_id}/results")
    t1_results = r.get_json()["results"]
    check(
        "Teacher 1 sees all 4 class attempts with student_name",
        r.status_code == 200
        and len(t1_results) == 4
        and all("student_name" in item for item in t1_results),
    )

    r = t2_client.get(f"/api/quizzes/{quiz_id}/results")
    check_d8_error("Teacher 2 GET results on Course 1 -> 403", r, 403, "FORBIDDEN")

    # Teacher 1 GET course detail includes enriched students list
    r = t1_client.get(f"/api/courses/{course1_id}")
    students = r.get_json().get("students", [])
    by_id = {st["id"]: st for st in students}
    check(
        "Teacher 1 course detail includes student quiz progress",
        r.status_code == 200
        and len(students) == 2
        and by_id[l1_id]["completed_quizzes"] == 1
        and by_id[l1_id]["total_quizzes"] == 1
        and by_id[l1_id]["avg_score"] == 33.3
        and by_id[l2_id]["completed_quizzes"] == 1
        and by_id[l2_id]["total_quizzes"] == 1
        and by_id[l2_id]["avg_score"] == 100.0,
    )

    # Admin can inspect course detail, quiz, results, and missing resources return 404
    r = admin_client.get(f"/api/courses/{course1_id}")
    check("Admin GET course detail -> 200 with students", r.status_code == 200 and len(r.get_json().get("students", [])) == 2)
    r = admin_client.get(f"/api/quizzes/{quiz_id}")
    check("Admin GET quiz -> 200 with answers", r.status_code == 200 and "correct_index" in r.get_json()["quiz"]["questions"][0])
    r = admin_client.get("/api/courses/99999")
    check_d8_error("Missing course -> 404 D8", r, 404, "NOT_FOUND")
    r = admin_client.get("/api/quizzes/99999")
    check_d8_error("Missing quiz -> 404 D8", r, 404, "NOT_FOUND")

    # ---- [6] Migration 002 Sanity Check --------------------------------------
    print("\n[6] Migration 002 sanity check")
    mig_path = os.path.join(
        os.path.dirname(__file__),
        "..",
        "migrations",
        "versions",
        "002_learning_tables.py",
    )
    spec = importlib.util.spec_from_file_location("mig_002", mig_path)
    mig_mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mig_mod)
    check("Migration revision == '002_learning_tables'", mig_mod.revision == "002_learning_tables")
    check("Migration down_revision == '001_core_tables'", mig_mod.down_revision == "001_core_tables")
    check("Migration has upgrade() and downgrade()", callable(mig_mod.upgrade) and callable(mig_mod.downgrade))

    print(f"\n{'=' * 50}")
    print(f"  PASSED: {passed}  |  FAILED: {failed}")
    print(f"{'=' * 50}")
    if __name__ == "__main__":
        sys.exit(1 if failed else 0)
