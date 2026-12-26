"""Automated tests for Phase 2 features (Auth/Profile, Progress, Quiz CRUD/Review/Timer, Admin CRUD, Discussions moderation, Video history)."""

from datetime import datetime, timedelta, timezone
import io
import os
import sys
import tempfile

_test_upload_dir = tempfile.TemporaryDirectory()
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["SECRET_KEY"] = "test-phase2-secret"
os.environ["UPLOAD_DIR"] = _test_upload_dir.name
os.environ["MIN_LECTURE_STUDY_SECONDS"] = "0"

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from alembic.script import ScriptDirectory
from werkzeug.security import generate_password_hash

from app import create_app
from app.auth.models import User
from app.core.database import db
from app.quizzes.models import QuizAttempt
from app.video_calls.video_session import VideoSession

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


def check_d8(label, response, expected_status, expected_code=None):
    body = response.get_json(silent=True) or {}
    err = body.get("error") if isinstance(body, dict) else None
    ok = (
        response.status_code == expected_status
        and isinstance(err, dict)
        and "code" in err
        and "message" in err
        and "details" in err
        and (expected_code is None or err.get("code") == expected_code)
    )
    if not ok:
        print(f"    -> Got status={response.status_code}, body={body}")
    check(label, ok)


def reg_login(email, password, full_name):
    c = app.test_client()
    r = c.post(
        "/api/auth/register",
        json={"email": email, "password": password, "full_name": full_name},
    )
    assert r.status_code == 201, f"reg failed: {r.data}"
    lg = c.post("/api/auth/login", json={"email": email, "password": password})
    assert lg.status_code == 200, f"login failed: {lg.data}"
    b = lg.get_json()
    return c, b["user"]["id"], b["csrf_token"]


def login_as(email, password):
    c = app.test_client()
    lg = c.post("/api/auth/login", json={"email": email, "password": password})
    assert lg.status_code == 200, f"login failed: {lg.data}"
    b = lg.get_json()
    return c, b["user"]["id"], b["csrf_token"]


with app.app_context():
    db.create_all()

    # ---- [1] Auth hardening, Profile & Password rotation ---------------------
    print("\n[1] Auth hardening, profile update & password rotation")
    anon = app.test_client()
    r = anon.post("/api/courses/1/enroll", json={})
    check_d8("Unauthenticated POST returns 401 before CSRF 403", r, 401, "UNAUTHORIZED")

    admin = User(
        email="admin@p2.test",
        password_hash=generate_password_hash("adminpass"),
        full_name="Admin P2",
        role="admin",
    )
    db.session.add(admin)
    db.session.commit()
    admin_c, admin_id, admin_csrf = login_as("admin@p2.test", "adminpass")

    l1_c, l1_id, l1_csrf = reg_login("  L1@P2.TEST ", "pass123", "  Learner One  ")
    r_dup = anon.post(
        "/api/auth/register",
        json={"email": "l1@p2.test", "password": "pass123", "full_name": "Dup"},
    )
    check_d8("Case-insensitive duplicate email -> 409", r_dup, 409, "CONFLICT")

    # Update profile ignores role/email tampering
    r = l1_c.patch(
        "/api/auth/me",
        json={"full_name": "Updated Learner", "role": "admin", "email": "hack@x.com"},
        headers={"X-CSRF-Token": l1_csrf},
    )
    u = (r.get_json() or {}).get("user", {})
    check(
        "PATCH /auth/me updates name & ignores role/email",
        r.status_code == 200
        and u.get("full_name") == "Updated Learner"
        and u.get("role") == "learner"
        and u.get("email") == "l1@p2.test",
    )
    r = l1_c.patch(
        "/api/auth/me",
        json={"full_name": "A"},
        headers={"X-CSRF-Token": l1_csrf},
    )
    check_d8("Reject too-short full_name -> 400", r, 400, "BAD_REQUEST")

    # Password change rotates CSRF token
    r = l1_c.post(
        "/api/auth/change-password",
        json={"current_password": "wrong", "new_password": "newpass123"},
        headers={"X-CSRF-Token": l1_csrf},
    )
    check_d8("Reject wrong current_password -> 400", r, 400, "BAD_REQUEST")
    r = l1_c.post(
        "/api/auth/change-password",
        json={"current_password": "pass123", "new_password": "newpass123"},
        headers={"X-CSRF-Token": l1_csrf},
    )
    new_csrf = (r.get_json() or {}).get("csrf_token")
    check(
        "Change password succeeds and returns new CSRF token",
        r.status_code == 200 and new_csrf and new_csrf != l1_csrf,
    )
    r_old_csrf = l1_c.patch(
        "/api/auth/me",
        json={"full_name": "Should Fail"},
        headers={"X-CSRF-Token": l1_csrf},
    )
    check_d8("Old CSRF token rejected after password change -> 403", r_old_csrf, 403, "CSRF_ERROR")
    l1_csrf = new_csrf
    l1_c2, _, _ = login_as("l1@p2.test", "newpass123")
    check("Login with new password works", l1_c2.get("/api/auth/me").status_code == 200)

    # Setup Teacher 1, Teacher 2, Learner 2
    _, t1_id, _ = reg_login("t1@p2.test", "pass123", "Teacher One")
    _, t2_id, _ = reg_login("t2@p2.test", "pass123", "Teacher Two")
    l2_c, l2_id, l2_csrf = reg_login("l2@p2.test", "pass123", "Learner Two")
    admin_c.patch(f"/api/admin/users/{t1_id}/role", json={"role": "teacher"}, headers={"X-CSRF-Token": admin_csrf})
    admin_c.patch(f"/api/admin/users/{t2_id}/role", json={"role": "teacher"}, headers={"X-CSRF-Token": admin_csrf})
    t1_c, _, t1_csrf = login_as("t1@p2.test", "pass123")
    t2_c, _, t2_csrf = login_as("t2@p2.test", "pass123")

    # ---- [2] Admin Course CRUD, Dedupe & Pagination --------------------------
    print("\n[2] Admin Course CRUD, teacher_ids dedupe & pagination")
    r = admin_c.post(
        "/api/admin/courses",
        json={"title": "Course Alpha", "description": "Desc A", "teacher_ids": [t1_id, t1_id]},
        headers={"X-CSRF-Token": admin_csrf},
    )
    check("Create course deduplicates duplicate teacher_ids -> 201", r.status_code == 201)
    c1_id = r.get_json()["course"]["id"]

    r = admin_c.post(
        "/api/admin/courses",
        json={"title": "Course Temp", "description": "To delete", "teacher_ids": [t2_id]},
        headers={"X-CSRF-Token": admin_csrf},
    )
    c_temp_id = r.get_json()["course"]["id"]

    r = admin_c.put(
        f"/api/admin/courses/{c_temp_id}",
        json={"title": "Course Temp Updated", "teacher_ids": [t1_id, t2_id]},
        headers={"X-CSRF-Token": admin_csrf},
    )
    check(
        "Admin PUT course updates title & teachers -> 200",
        r.status_code == 200
        and r.get_json()["course"]["title"] == "Course Temp Updated"
        and len(r.get_json()["course"]["teachers"]) == 2,
    )
    r = admin_c.delete(f"/api/admin/courses/{c_temp_id}", headers={"X-CSRF-Token": admin_csrf})
    check("Admin DELETE course -> 200", r.status_code == 200)

    r_users = admin_c.get("/api/admin/users?q=teacher&page=1&limit=1")
    p_users = r_users.get_json()
    check(
        "GET /admin/users supports search & pagination",
        r_users.status_code == 200
        and len(p_users["users"]) == 1
        and p_users["pagination"]["total"] == 2
        and p_users["pagination"]["total_pages"] == 2,
    )
    r_logs = admin_c.get("/api/admin/logs?page=1&limit=2")
    p_logs = r_logs.get_json()
    check(
        "GET /admin/logs supports pagination",
        r_logs.status_code == 200
        and len(p_logs["logs"]) == 2
        and p_logs["pagination"]["total"] >= 4,
    )

    # ---- [3] Course Progress & Dashboard -------------------------------------
    print("\n[3] Course progress tracking (lecture_completions) & dashboard")
    lec1 = t1_c.post(
        f"/api/courses/{c1_id}/lectures",
        json={"title": "Lec 1", "content_type": "article", "body": "Body 1"},
        headers={"X-CSRF-Token": t1_csrf},
    ).get_json()["lecture"]["id"]
    lec2 = t1_c.post(
        f"/api/courses/{c1_id}/lectures",
        json={"title": "Lec 2", "content_type": "article", "body": "Body 2"},
        headers={"X-CSRF-Token": t1_csrf},
    ).get_json()["lecture"]["id"]

    # Enroll & approve Learner 1 and Learner 2
    l1_c.post(f"/api/courses/{c1_id}/enroll", json={}, headers={"X-CSRF-Token": l1_csrf})
    t1_c.post(f"/api/courses/{c1_id}/enrollment-requests/{l1_id}/approve", headers={"X-CSRF-Token": t1_csrf})

    # Learner 2 cannot mark complete before enrolling
    r = l2_c.post(f"/api/lectures/{lec1}/complete", headers={"X-CSRF-Token": l2_csrf})
    check_d8("Unenrolled learner mark lecture complete -> 403", r, 403, "FORBIDDEN")

    # Learner 1 marks lec1 complete (idempotent)
    r = l1_c.post(f"/api/lectures/{lec1}/complete", headers={"X-CSRF-Token": l1_csrf})
    prog = r.get_json()["progress"]
    check(
        "Mark lec1 complete -> 50% (1/2) and next_lecture_id == lec2",
        r.status_code == 200
        and prog["completed_lectures"] == 1
        and prog["total_lectures"] == 2
        and prog["progress_percent"] == 50
        and prog["next_lecture_id"] == lec2,
    )
    r_repeat = l1_c.post(f"/api/lectures/{lec1}/complete", headers={"X-CSRF-Token": l1_csrf})
    check("Repeat complete is idempotent -> 200", r_repeat.status_code == 200)

    r_courses = l1_c.get("/api/courses?q=alpha&page=1&limit=5")
    courses_data = r_courses.get_json()
    check(
        "GET /courses supports ?q=&page=&limit= and returns progress",
        r_courses.status_code == 200
        and len(courses_data["courses"]) == 1
        and courses_data["courses"][0]["progress"]["progress_percent"] == 50
        and courses_data["pagination"]["total"] == 1,
    )

    # Check is_completed flag on GET /lectures and Teacher student progress
    lecs_res = l1_c.get(f"/api/courses/{c1_id}/lectures").get_json()["lectures"]
    check(
        "GET /courses/<id>/lectures includes is_completed flags",
        lecs_res[0]["is_completed"] is True and lecs_res[1]["is_completed"] is False,
    )
    st_row = t1_c.get(f"/api/courses/{c1_id}").get_json()["students"][0]
    check(
        "Teacher course students includes completed_lectures & progress_percent",
        st_row["completed_lectures"] == 1 and st_row["progress_percent"] == 50,
    )

    # Dashboard for all 3 roles
    d_l1 = l1_c.get("/api/users/me/dashboard").get_json()
    d_t1 = t1_c.get("/api/users/me/dashboard").get_json()
    d_admin = admin_c.get("/api/users/me/dashboard").get_json()
    check(
        "Dashboard returns learner stats & enrolled courses",
        d_l1["role"] == "learner" and d_l1["stats"]["enrolled_count"] == 1,
    )
    check(
        "Dashboard returns teacher stats & teaching courses",
        d_t1["role"] == "teacher" and d_t1["stats"]["teaching_courses_count"] == 1,
    )
    check(
        "Dashboard returns admin stats & recent logs",
        d_admin["role"] == "admin" and d_admin["stats"]["total_courses"] == 1 and len(d_admin["recent_logs"]) >= 1,
    )

    # Uncomplete lec1
    r = l1_c.delete(f"/api/lectures/{lec1}/complete", headers={"X-CSRF-Token": l1_csrf})
    check(
        "DELETE /lectures/<id>/complete resets progress to 0%",
        r.status_code == 200 and r.get_json()["progress"]["progress_percent"] == 0,
    )

    # ---- [4] Quiz CRUD, Server-side Timer & Attempt Review -------------------
    print("\n[4] Quiz CRUD, server-side timer, expiration & attempt review")
    quiz_body = {
        "title": "Quiz Editable",
        "duration_minutes": 10,
        "questions": [
            {"question_text": "1+1=?", "options": ["1", "2"], "correct_index": 1},
            {"question_text": "2+2=?", "options": ["3", "4"], "correct_index": 1},
        ],
    }
    q_temp_id = t1_c.post(
        f"/api/courses/{c1_id}/quizzes", json=quiz_body, headers={"X-CSRF-Token": t1_csrf}
    ).get_json()["quiz"]["id"]
    r_upd = t1_c.put(
        f"/api/quizzes/{q_temp_id}",
        json={"title": "Quiz Edited", "duration_minutes": 15, "questions": quiz_body["questions"][:1]},
        headers={"X-CSRF-Token": t1_csrf},
    )
    check(
        "Teacher updates quiz questions when 0 attempts -> 200",
        r_upd.status_code == 200
        and r_upd.get_json()["quiz"]["title"] == "Quiz Edited"
        and len(r_upd.get_json()["quiz"]["questions"]) == 1,
    )
    r_del = t1_c.delete(f"/api/quizzes/{q_temp_id}", headers={"X-CSRF-Token": t1_csrf})
    check("Teacher deletes quiz -> 200", r_del.status_code == 200)

    # Quiz A with server-side timer
    q_created = t1_c.post(
        f"/api/courses/{c1_id}/quizzes", json=quiz_body, headers={"X-CSRF-Token": t1_csrf}
    ).get_json()["quiz"]
    qid = q_created["id"]
    q_ids = [q["id"] for q in q_created["questions"]]

    s1 = l1_c.post(f"/api/quizzes/{qid}/start", json={}, headers={"X-CSRF-Token": l1_csrf})
    s1_body = s1.get_json()
    aid = s1_body["attempt_id"]
    check(
        "POST /quizzes/<id>/start creates in_progress attempt -> 201",
        s1.status_code == 201 and s1_body["status"] == "in_progress" and s1_body["remaining_seconds"] > 0,
    )
    s2 = l1_c.post(f"/api/quizzes/{qid}/start", json={}, headers={"X-CSRF-Token": l1_csrf})
    check(
        "Repeat /start resumes same attempt_id -> 200",
        s2.status_code == 200 and s2.get_json()["attempt_id"] == aid,
    )
    # Cannot inspect answers while in_progress
    r_in_prog = l1_c.get(f"/api/quizzes/{qid}/attempts/{aid}")
    check_d8("Cannot view attempt detail while in_progress -> 409", r_in_prog, 409, "ATTEMPT_IN_PROGRESS")
    check(
        "GET /results excludes in_progress attempts",
        len(l1_c.get(f"/api/quizzes/{qid}/results").get_json()["results"]) == 0,
    )

    # Submit valid attempt_id
    r_sub = l1_c.post(
        f"/api/quizzes/{qid}/attempts",
        json={
            "attempt_id": aid,
            "answers": [
                {"question_id": q_ids[0], "selected_index": 1},
                {"question_id": q_ids[1], "selected_index": 0},
            ],
        },
        headers={"X-CSRF-Token": l1_csrf},
    )
    check(
        "Submit started attempt -> 201 & score 1/2",
        r_sub.status_code == 201 and r_sub.get_json()["score"] == 1.0,
    )
    r_resub = l1_c.post(
        f"/api/quizzes/{qid}/attempts",
        json={"attempt_id": aid, "answers": []},
        headers={"X-CSRF-Token": l1_csrf},
    )
    check_d8("Double submit same attempt_id -> 409 ALREADY_SUBMITTED", r_resub, 409, "ALREADY_SUBMITTED")

    # Questions locked after submitted attempt exists
    r_lock = t1_c.put(
        f"/api/quizzes/{qid}",
        json={"questions": quiz_body["questions"][:1]},
        headers={"X-CSRF-Token": t1_csrf},
    )
    check_d8("Cannot edit quiz questions after submission -> 409", r_lock, 409, "CONFLICT")
    r_meta = t1_c.put(
        f"/api/quizzes/{qid}",
        json={"title": "Renamed Quiz", "duration_minutes": 20},
        headers={"X-CSRF-Token": t1_csrf},
    )
    check("Can still edit title/duration after submission -> 200", r_meta.status_code == 200)

    # Attempt review + anti-IDOR
    r_rev = l1_c.get(f"/api/quizzes/{qid}/attempts/{aid}")
    rev = (r_rev.get_json() or {}).get("attempt", {})
    check(
        "Owner Learner views attempt detail with is_correct",
        r_rev.status_code == 200
        and len(rev.get("questions", [])) == 2
        and rev["questions"][0]["is_correct"] is True
        and rev["questions"][1]["is_correct"] is False,
    )
    check_d8("Other Learner blocked from viewing attempt -> 403", l2_c.get(f"/api/quizzes/{qid}/attempts/{aid}"), 403, "FORBIDDEN")
    check_d8("Unassigned Teacher 2 blocked from viewing attempt -> 403", t2_c.get(f"/api/quizzes/{qid}/attempts/{aid}"), 403, "FORBIDDEN")
    check("Assigned Teacher 1 can view attempt detail -> 200", t1_c.get(f"/api/quizzes/{qid}/attempts/{aid}").status_code == 200)

    # Expired timer enforcement
    s_exp = l1_c.post(f"/api/quizzes/{qid}/start", json={}, headers={"X-CSRF-Token": l1_csrf}).get_json()
    exp_id = s_exp["attempt_id"]
    exp_row = db.session.get(QuizAttempt, exp_id)
    exp_row.started_at = datetime.now(timezone.utc) - timedelta(minutes=25)
    db.session.commit()
    r_exp = l1_c.post(
        f"/api/quizzes/{qid}/attempts",
        json={"attempt_id": exp_id, "answers": [{"question_id": q_ids[0], "selected_index": 1}]},
        headers={"X-CSRF-Token": l1_csrf},
    )
    check_d8("Expired timer rejects late submission -> 409 TIME_EXPIRED", r_exp, 409, "TIME_EXPIRED")

    # ---- [5] Leave/Cancel Enrollment & Teacher Remove Student ----------------
    print("\n[5] Leave/cancel enrollment & Teacher remove student")
    l2_c.post(f"/api/courses/{c1_id}/enroll", json={}, headers={"X-CSRF-Token": l2_csrf})
    r_cancel = l2_c.delete(f"/api/courses/{c1_id}/enroll", headers={"X-CSRF-Token": l2_csrf})
    check("Learner 2 cancels pending request -> 200", r_cancel.status_code == 200)

    r_kick_bad = t2_c.delete(f"/api/courses/{c1_id}/students/{l1_id}", headers={"X-CSRF-Token": t2_csrf})
    check_d8("Unassigned Teacher 2 cannot remove student -> 403", r_kick_bad, 403, "FORBIDDEN")

    r_kick = t1_c.delete(f"/api/courses/{c1_id}/students/{l1_id}", headers={"X-CSRF-Token": t1_csrf})
    check("Assigned Teacher 1 removes Learner 1 -> 200", r_kick.status_code == 200)

    # Re-enroll both for Discussions & Video tests
    l1_c.post(f"/api/courses/{c1_id}/enroll", json={}, headers={"X-CSRF-Token": l1_csrf})
    t1_c.post(f"/api/courses/{c1_id}/enrollment-requests/{l1_id}/approve", headers={"X-CSRF-Token": t1_csrf})
    l2_c.post(f"/api/courses/{c1_id}/enroll", json={}, headers={"X-CSRF-Token": l2_csrf})
    t1_c.post(f"/api/courses/{c1_id}/enrollment-requests/{l2_id}/approve", headers={"X-CSRF-Token": t1_csrf})

    # ---- [6] Discussions Moderation, Pagination & Video History --------------
    print("\n[6] Discussions edit/delete/pin, pagination & video history")
    d1 = l1_c.post(
        f"/api/courses/{c1_id}/discussions",
        json={"title": "First Topic", "content": "Hello"},
        headers={"X-CSRF-Token": l1_csrf},
    ).get_json()
    d2 = l2_c.post(
        f"/api/courses/{c1_id}/discussions",
        json={"title": "Second Topic", "content": "World"},
        headers={"X-CSRF-Token": l2_csrf},
    ).get_json()

    r_edit_bad = l2_c.put(
        f"/api/discussions/{d1['id']}",
        json={"title": "Hijack", "content": "Nope"},
        headers={"X-CSRF-Token": l2_csrf},
    )
    check("Non-author cannot edit discussion -> 403", r_edit_bad.status_code == 403)
    r_edit_ok = l1_c.put(
        f"/api/discussions/{d1['id']}",
        json={"title": "First Topic Edited", "content": "Updated"},
        headers={"X-CSRF-Token": l1_csrf},
    )
    check("Author edits discussion -> 200", r_edit_ok.status_code == 200 and r_edit_ok.get_json()["discussion"]["title"] == "First Topic Edited")

    check("Learner cannot pin discussion -> 403", l1_c.patch(f"/api/discussions/{d1['id']}/pin", json={}, headers={"X-CSRF-Token": l1_csrf}).status_code == 403)
    r_pin = t1_c.patch(f"/api/discussions/{d1['id']}/pin", json={"is_pinned": True}, headers={"X-CSRF-Token": t1_csrf})
    check("Teacher pins older topic -> 200", r_pin.status_code == 200 and r_pin.get_json()["discussion"]["is_pinned"] is True)

    d_list = l1_c.get(f"/api/courses/{c1_id}/discussions?page=1&limit=1").get_json()
    check(
        "Pinned topic appears first & pagination metadata returned",
        d_list["discussions"][0]["id"] == d1["id"] and d_list["pagination"]["total"] == 2,
    )

    rep = l1_c.post(
        f"/api/discussions/{d1['id']}/replies",
        json={"content": "My reply"},
        headers={"X-CSRF-Token": l1_csrf},
    ).get_json()
    check("Other learner cannot delete reply -> 403", l2_c.delete(f"/api/discussions/{d1['id']}/replies/{rep['id']}", headers={"X-CSRF-Token": l2_csrf}).status_code == 403)
    check("Teacher deletes reply -> 200", t1_c.delete(f"/api/discussions/{d1['id']}/replies/{rep['id']}", headers={"X-CSRF-Token": t1_csrf}).status_code == 200)
    check("Other learner cannot delete topic -> 403", l2_c.delete(f"/api/discussions/{d1['id']}", headers={"X-CSRF-Token": l2_csrf}).status_code == 403)
    check("Author deletes topic -> 200", l1_c.delete(f"/api/discussions/{d1['id']}", headers={"X-CSRF-Token": l1_csrf}).status_code == 200)

    # Video call session history
    now_utc = datetime.now(timezone.utc)
    db.session.add(
        VideoSession(
            course_id=c1_id,
            room_name=f"course_{c1_id}",
            started_by=t1_id,
            started_at=now_utc - timedelta(minutes=30),
            ended_at=now_utc,
        )
    )
    db.session.commit()
    vh = l1_c.get(f"/api/courses/{c1_id}/video-calls/history")
    sessions = (vh.get_json() or {}).get("sessions", [])
    check(
        "GET /video-calls/history returns session with duration_minutes",
        vh.status_code == 200
        and len(sessions) == 1
        and sessions[0]["duration_minutes"] == 30
        and sessions[0]["is_active"] is False,
    )

    # ---- [7] Lecture Reordering & Image Upload API -------------------------
    print("\n[7] Lecture reordering & secure image upload")
    c_ord = admin_c.post(
        "/api/admin/courses",
        json={"title": "Order Test Course", "description": "Testing order", "teacher_ids": [t1_id]},
        headers={"X-CSRF-Token": admin_csrf},
    ).get_json()["course"]["id"]
    ol1_resp = t1_c.post(
        f"/api/courses/{c_ord}/lectures",
        json={"title": "L1", "chapter": "Chương 1: Khởi đầu", "content_type": "article", "body": "one"},
        headers={"X-CSRF-Token": t1_csrf},
    ).get_json()["lecture"]
    ol1 = ol1_resp["id"]
    check("Create lecture saves chapter", ol1_resp.get("chapter") == "Chương 1: Khởi đầu")
    ol2 = t1_c.post(
        f"/api/courses/{c_ord}/lectures",
        json={"title": "L2", "chapter": "Chương 1: Khởi đầu", "content_type": "article", "body": "two"},
        headers={"X-CSRF-Token": t1_csrf},
    ).get_json()["lecture"]["id"]
    ol3 = t1_c.post(
        f"/api/courses/{c_ord}/lectures",
        json={"title": "L3", "chapter": "Chương 1: Khởi đầu", "content_type": "article", "body": "three"},
        headers={"X-CSRF-Token": t1_csrf},
    ).get_json()["lecture"]["id"]

    # Move L2 -> position 1 => [L2:1, L1:2, L3:3]
    r_mv1 = t1_c.put(
        f"/api/lectures/{ol2}",
        json={"order_index": 1},
        headers={"X-CSRF-Token": t1_csrf},
    )
    seq1 = [
        (x["id"], x["order_index"])
        for x in t1_c.get(f"/api/courses/{c_ord}/lectures").get_json()["lectures"]
    ]
    check(
        "Moving lecture 2->1 shifts sibling down without duplicates",
        r_mv1.status_code == 200 and seq1 == [(ol2, 1), (ol1, 2), (ol3, 3)],
    )

    # Move L2 (currently at 1) -> position 3 => [L1:1, L3:2, L2:3]
    r_mv2 = t1_c.put(
        f"/api/lectures/{ol2}",
        json={"order_index": 3},
        headers={"X-CSRF-Token": t1_csrf},
    )
    seq2 = [
        (x["id"], x["order_index"])
        for x in t1_c.get(f"/api/courses/{c_ord}/lectures").get_json()["lectures"]
    ]
    check(
        "Moving lecture 1->3 shifts siblings up without duplicates",
        r_mv2.status_code == 200 and seq2 == [(ol1, 1), (ol3, 2), (ol2, 3)],
    )

    # Delete middle lecture (L3 at 2) => [L1:1, L2:2]
    r_del_mid = t1_c.delete(
        f"/api/lectures/{ol3}",
        headers={"X-CSRF-Token": t1_csrf},
    )
    seq3 = [
        (x["id"], x["order_index"])
        for x in t1_c.get(f"/api/courses/{c_ord}/lectures").get_json()["lectures"]
    ]
    check(
        "Deleting middle lecture compacts order_index to 1..N",
        r_del_mid.status_code == 200 and seq3 == [(ol1, 1), (ol2, 2)],
    )

    # Image upload security checks
    valid_png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    r_up_ok = t1_c.post(
        "/api/uploads/images",
        data={"file": (io.BytesIO(valid_png), "diagram.png")},
        content_type="multipart/form-data",
        headers={"X-CSRF-Token": t1_csrf},
    )
    up_json = r_up_ok.get_json() or {}
    check(
        "Teacher uploads valid PNG -> 201 with /api/uploads/images/ url",
        r_up_ok.status_code == 201
        and up_json.get("url", "").startswith("/api/uploads/images/")
        and up_json.get("filename", "").endswith(".png"),
    )

    # Attach uploaded image to a lecture in c1_id (where l1 is enrolled) before learner fetches it
    t1_c.put(
        f"/api/lectures/{lec1}",
        json={"body": f"![diagram]({up_json.get('url', '')})"},
        headers={"X-CSRF-Token": t1_csrf},
    )
    r_get_img = l1_c.get(up_json.get("url", "/api/uploads/images/missing.png"))
    check(
        "Enrolled learner fetches uploaded PNG with nosniff & private cache",
        r_get_img.status_code == 200
        and r_get_img.headers.get("X-Content-Type-Options") == "nosniff"
        and "private" in (r_get_img.headers.get("Cache-Control") or ""),
    )
    r_get_img.close()

    r_up_svg = t1_c.post(
        "/api/uploads/images",
        data={"file": (io.BytesIO(b"<svg><script>alert(1)</script></svg>"), "bad.svg")},
        content_type="multipart/form-data",
        headers={"X-CSRF-Token": t1_csrf},
    )
    check_d8("Reject SVG upload -> 400 BAD_REQUEST", r_up_svg, 400, "BAD_REQUEST")

    r_up_learner = l1_c.post(
        "/api/uploads/images",
        data={"file": (io.BytesIO(valid_png), "hack.png")},
        content_type="multipart/form-data",
        headers={"X-CSRF-Token": l1_csrf},
    )
    check_d8("Learner cannot upload image -> 403 FORBIDDEN", r_up_learner, 403, "FORBIDDEN")

    r_trav = l1_c.get("/api/uploads/images/..%2F..%2Frun.py")
    check("Reject path traversal filename -> 404", r_trav.status_code == 404)

    r_upd_ch = t1_c.put(
        f"/api/lectures/{ol1}",
        json={"chapter": "Chương 1: Mở đầu"},
        headers={"X-CSRF-Token": t1_csrf},
    )
    check(
        "Update lecture chapter persists -> 200",
        r_upd_ch.status_code == 200 and r_upd_ch.get_json()["lecture"]["chapter"] == "Chương 1: Mở đầu",
    )

    # Chapter-aware contiguous ordering & chapter reorder endpoint
    c_ch = admin_c.post(
        "/api/admin/courses",
        json={"title": "Chapters Course", "description": "Testing chapter ordering", "teacher_ids": [t1_id]},
        headers={"X-CSRF-Token": admin_csrf},
    ).get_json()["course"]["id"]
    ch1_a = t1_c.post(
        f"/api/courses/{c_ch}/lectures",
        json={"title": "Ch1 A", "chapter": "Chương 1", "content_type": "article"},
        headers={"X-CSRF-Token": t1_csrf},
    ).get_json()["lecture"]["id"]
    ch1_b = t1_c.post(
        f"/api/courses/{c_ch}/lectures",
        json={"title": "Ch1 B", "chapter": "Chương 1", "content_type": "article"},
        headers={"X-CSRF-Token": t1_csrf},
    ).get_json()["lecture"]["id"]
    ch2_a = t1_c.post(
        f"/api/courses/{c_ch}/lectures",
        json={"title": "Ch2 A", "chapter": "Chương 2", "content_type": "article"},
        headers={"X-CSRF-Token": t1_csrf},
    ).get_json()["lecture"]["id"]
    # Move Ch1 B -> Chương 2 position 1 => [Ch1 A (Ch1):1, Ch1 B (Ch2):2, Ch2 A (Ch2):3]
    r_mv_ch = t1_c.put(
        f"/api/lectures/{ch1_b}",
        json={"chapter": "Chương 2", "chapter_order": 1},
        headers={"X-CSRF-Token": t1_csrf},
    )
    ch_seq1 = [
        (x["id"], x["chapter"], x["order_index"])
        for x in t1_c.get(f"/api/courses/{c_ch}/lectures").get_json()["lectures"]
    ]
    check(
        "Move lecture to another chapter at chapter_order=1 keeps 1..N contiguous",
        r_mv_ch.status_code == 200
        and ch_seq1 == [(ch1_a, "Chương 1", 1), (ch1_b, "Chương 2", 2), (ch2_a, "Chương 2", 3)],
    )
    # Reorder inside Chương 2: move Ch2 A -> chapter_order=1
    t1_c.put(
        f"/api/lectures/{ch2_a}",
        json={"chapter_order": 1},
        headers={"X-CSRF-Token": t1_csrf},
    )
    ch_seq2 = [
        (x["id"], x["order_index"])
        for x in t1_c.get(f"/api/courses/{c_ch}/lectures").get_json()["lectures"]
    ]
    check(
        "Reorder within chapter 2 keeps chapter 1 intact",
        ch_seq2 == [(ch1_a, 1), (ch2_a, 2), (ch1_b, 3)],
    )
    # Swap chapters: Chương 2 before Chương 1
    r_reord_ch = t1_c.put(
        f"/api/courses/{c_ch}/chapters/reorder",
        json={"chapters": ["Chương 2", "Chương 1"]},
        headers={"X-CSRF-Token": t1_csrf},
    )
    ch_seq3 = [
        (x["id"], x["chapter"], x["order_index"])
        for x in (r_reord_ch.get_json() or {}).get("lectures", [])
    ]
    check(
        "PUT /courses/<id>/chapters/reorder swaps chapters & renumbers 1..N",
        r_reord_ch.status_code == 200
        and ch_seq3 == [(ch2_a, "Chương 2", 1), (ch1_b, "Chương 2", 2), (ch1_a, "Chương 1", 3)],
    )
    check(
        "Learner cannot reorder chapters -> 403",
        l1_c.put(
            f"/api/courses/{c_ch}/chapters/reorder",
            json={"chapters": ["Chương 1", "Chương 2"]},
            headers={"X-CSRF-Token": l1_csrf},
        ).status_code == 403,
    )

    # ---- [8] Quiz Chapter & Due Date Enforcement ----------------------------
    print("\n[8] Quiz chapter assignment, due_at & QUIZ_CLOSED")
    future_due = (datetime.now(timezone.utc) + timedelta(days=3)).isoformat()
    past_due = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()
    r_q_due = t1_c.post(
        f"/api/courses/{c1_id}/quizzes",
        json={
            "title": "Due Date Quiz",
            "chapter": "Chương 2: Bảo mật",
            "duration_minutes": 10,
            "due_at": future_due,
            "questions": [
                {"question_text": "1+1=?", "options": ["1", "2"], "correct_index": 1}
            ],
        },
        headers={"X-CSRF-Token": t1_csrf},
    )
    q_due_obj = (r_q_due.get_json() or {}).get("quiz", {})
    q_due_id = q_due_obj.get("id")
    check(
        "Create quiz saves chapter & due_at -> 201",
        r_q_due.status_code == 201
        and q_due_obj.get("chapter") == "Chương 2: Bảo mật"
        and bool(q_due_obj.get("due_at")),
    )

    c1_detail_q = l1_c.get(f"/api/courses/{c1_id}").get_json()["quizzes"]
    matched_q = next((q for q in c1_detail_q if q["id"] == q_due_id), None)
    check(
        "GET /courses/<id> returns quiz chapter, due_at & is_completed=False",
        matched_q is not None
        and matched_q.get("chapter") == "Chương 2: Bảo mật"
        and bool(matched_q.get("due_at"))
        and matched_q.get("is_completed") is False,
    )

    # Submit before due_at -> is_completed becomes True
    l1_c.post(
        f"/api/quizzes/{q_due_id}/attempts",
        json={"answers": [{"question_id": q_due_obj["questions"][0]["id"], "selected_index": 1}]},
        headers={"X-CSRF-Token": l1_csrf},
    )
    c1_detail_after = l1_c.get(f"/api/courses/{c1_id}").get_json()["quizzes"]
    matched_after = next((q for q in c1_detail_after if q["id"] == q_due_id), None)
    check("Quiz is_completed flips True after submission", matched_after and matched_after.get("is_completed") is True)

    # Update chapter & due_at to the past even after submission -> 200
    r_q_past = t1_c.put(
        f"/api/quizzes/{q_due_id}",
        json={"chapter": "Chương 3: Tổng kết", "due_at": past_due},
        headers={"X-CSRF-Token": t1_csrf},
    )
    check(
        "Update quiz chapter & due_at allowed after submission -> 200",
        r_q_past.status_code == 200 and r_q_past.get_json()["quiz"]["chapter"] == "Chương 3: Tổng kết",
    )

    r_start_closed = l1_c.post(
        f"/api/quizzes/{q_due_id}/start",
        json={},
        headers={"X-CSRF-Token": l1_csrf},
    )
    check_d8("Start overdue quiz -> 409 QUIZ_CLOSED", r_start_closed, 409, "QUIZ_CLOSED")

    r_sub_closed = l1_c.post(
        f"/api/quizzes/{q_due_id}/attempts",
        json={"answers": []},
        headers={"X-CSRF-Token": l1_csrf},
    )
    check_d8("Submit overdue quiz -> 409 QUIZ_CLOSED", r_sub_closed, 409, "QUIZ_CLOSED")

    # ---- [9] Course Materials / PDF Slide Handouts -------------------------
    print("\n[9] Course materials & PDF upload API")
    valid_pdf = b"%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n"
    r_pdf_ok = t1_c.post(
        "/api/uploads/materials",
        data={"file": (io.BytesIO(valid_pdf), "slide_ch1.pdf")},
        content_type="multipart/form-data",
        headers={"X-CSRF-Token": t1_csrf},
    )
    pdf_json = r_pdf_ok.get_json() or {}
    check(
        "Teacher uploads valid PDF -> 201 with /api/uploads/materials/ url",
        r_pdf_ok.status_code == 201
        and pdf_json.get("url", "").startswith("/api/uploads/materials/")
        and pdf_json.get("filename", "").endswith(".pdf"),
    )

    r_pdf_fake = t1_c.post(
        "/api/uploads/materials",
        data={"file": (io.BytesIO(b"<html>bad</html>"), "fake.pdf")},
        content_type="multipart/form-data",
        headers={"X-CSRF-Token": t1_csrf},
    )
    check_d8("Reject fake non-PDF upload -> 400 BAD_REQUEST", r_pdf_fake, 400, "BAD_REQUEST")

    r_pdf_learner = l1_c.post(
        "/api/uploads/materials",
        data={"file": (io.BytesIO(valid_pdf), "hack.pdf")},
        content_type="multipart/form-data",
        headers={"X-CSRF-Token": l1_csrf},
    )
    check_d8("Learner cannot upload PDF -> 403 FORBIDDEN", r_pdf_learner, 403, "FORBIDDEN")

    r_mat_add = t1_c.post(
        f"/api/courses/{c1_id}/materials",
        json={
            "title": "Slide Chương 1",
            "chapter": "Chương 1: Kiến trúc",
            "file_url": pdf_json.get("url"),
            "file_name": "slide_ch1.pdf",
            "file_size": len(valid_pdf),
        },
        headers={"X-CSRF-Token": t1_csrf},
    )
    mat_id = (r_mat_add.get_json() or {}).get("material", {}).get("id")
    check("Teacher creates course material -> 201", r_mat_add.status_code == 201 and bool(mat_id))

    r_get_pdf = l1_c.get(pdf_json.get("url", "/api/uploads/materials/missing.pdf") + "?download=1")
    check(
        "Enrolled learner fetches PDF with nosniff, private cache & attachment",
        r_get_pdf.status_code == 200
        and r_get_pdf.headers.get("X-Content-Type-Options") == "nosniff"
        and "private" in (r_get_pdf.headers.get("Cache-Control") or "")
        and "attachment" in (r_get_pdf.headers.get("Content-Disposition") or ""),
    )
    r_get_pdf.close()

    r_pdf_trav = l1_c.get("/api/uploads/materials/..%2F..%2Frun.py")
    check("Reject PDF path traversal -> 404", r_pdf_trav.status_code == 404)

    check(
        "Teacher 2 cannot add material to Course 1 -> 403",
        t2_c.post(
            f"/api/courses/{c1_id}/materials",
            json={"title": "IDOR", "file_url": pdf_json.get("url")},
            headers={"X-CSRF-Token": t2_csrf},
        ).status_code == 403,
    )
    check(
        "Enrolled learner lists materials via GET /courses/<id>/materials -> 200",
        len((l1_c.get(f"/api/courses/{c1_id}/materials").get_json() or {}).get("materials", [])) == 1,
    )
    check(
        "GET /courses/<id> includes materials for enrolled learner",
        len((l1_c.get(f"/api/courses/{c1_id}").get_json() or {}).get("materials", [])) == 1,
    )
    check(
        "Unenrolled learner blocked from GET /materials -> 403",
        l2_c.get(f"/api/courses/{c_ord}/materials").status_code == 403,
    )
    check(
        "Teacher 2 cannot delete Course 1 material -> 403",
        t2_c.delete(f"/api/materials/{mat_id}", headers={"X-CSRF-Token": t2_csrf}).status_code == 403,
    )
    check(
        "Teacher 1 deletes Course 1 material -> 200",
        t1_c.delete(f"/api/materials/{mat_id}", headers={"X-CSRF-Token": t1_csrf}).status_code == 200,
    )

    # ---- [10] Alembic Linear Head Check --------------------------------------
    print("\n[10] Alembic migration graph check")
    mig_dir = os.path.join(os.path.dirname(__file__), "..", "migrations")
    sd = ScriptDirectory(mig_dir)
    check(
        "Single head is '010_security_and_study_tracking'",
        sd.get_heads() == ["010_security_and_study_tracking"],
    )

    _test_upload_dir.cleanup()
    print(f"\n{'=' * 50}")
    print(f"  PASSED: {passed}  |  FAILED: {failed}")
    print(f"{'=' * 50}")
    if __name__ == "__main__":
        sys.exit(1 if failed else 0)
