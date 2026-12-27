"""Quick smoke test – TV1 (T1.2–T1.5) with in-memory SQLite."""

import os, sys

# Force SQLite in-memory so no Postgres needed
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["SECRET_KEY"] = "test-secret"

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app import create_app
from app.core.database import db

app = create_app()

# ---- Pre-register test blueprint for scope test (must be before first request)
from flask import Blueprint, g, jsonify as jf
from app.core.security import login_required, require_role, require_course_scope

test_bp = Blueprint("test_scope", __name__)

@test_bp.route("/courses/<int:course_id>/test", methods=["POST"])
@login_required
@require_role("teacher", "admin")
@require_course_scope(param="course_id")
def scope_test(course_id):
    return jf({"ok": True, "user": g.current_user.email}), 200

app.register_blueprint(test_bp, url_prefix="/api")

client = app.test_client()

passed = 0
failed = 0


def check(label, condition):
    global passed, failed
    if condition:
        passed += 1
        print(f"  ✅ {label}")
    else:
        failed += 1
        print(f"  ❌ {label}")


with app.app_context():
    db.create_all()

    # ---- 1. Health -----------------------------------------------------------
    print("\n[1] Healthcheck")
    r = client.get("/api/health")
    check("GET /api/health → 200", r.status_code == 200)
    check("body has status=ok", r.get_json()["status"] == "ok")

    # ---- 2. Register ---------------------------------------------------------
    print("\n[2] Register")
    r = client.post("/api/auth/register", json={
        "email": "learner@test.com", "password": "pass123", "full_name": "Learner One"
    })
    check("POST /register → 201", r.status_code == 201)
    check("role defaults to learner", r.get_json()["user"]["role"] == "learner")

    # duplicate email
    r2 = client.post("/api/auth/register", json={
        "email": "learner@test.com", "password": "x", "full_name": "X"
    })
    check("duplicate email → 409", r2.status_code == 409)

    # missing fields
    r3 = client.post("/api/auth/register", json={"email": "x@x.com"})
    check("missing fields → 400", r3.status_code == 400)

    # ---- 3. Login ------------------------------------------------------------
    print("\n[3] Login")
    r = client.post("/api/auth/login", json={
        "email": "learner@test.com", "password": "pass123"
    })
    check("POST /login → 200", r.status_code == 200)
    body = r.get_json()
    check("response has csrf_token", "csrf_token" in body and len(body["csrf_token"]) > 0)
    check("response has user obj", body["user"]["email"] == "learner@test.com")
    csrf = body["csrf_token"]

    # wrong password
    r2 = client.post("/api/auth/login", json={
        "email": "learner@test.com", "password": "wrong"
    })
    check("wrong password → 401", r2.status_code == 401)

    # ---- 4. GET /me ----------------------------------------------------------
    print("\n[4] GET /me")
    r = client.get("/api/auth/me")
    check("GET /me → 200 (session active)", r.status_code == 200)
    check("/me returns csrf_token", "csrf_token" in r.get_json())

    # ---- 5. CSRF protection --------------------------------------------------
    print("\n[5] CSRF protection")
    r = client.post("/api/auth/logout")  # no CSRF header
    check("POST /logout without CSRF → 403", r.status_code == 403)

    r = client.post("/api/auth/logout", headers={"X-CSRF-Token": "bad-token"})
    check("POST /logout with bad CSRF → 403", r.status_code == 403)

    r = client.post("/api/auth/logout", headers={"X-CSRF-Token": csrf})
    check("POST /logout with valid CSRF → 200", r.status_code == 200)

    # after logout, /me should fail
    r = client.get("/api/auth/me")
    check("GET /me after logout → 401", r.status_code == 401)

    # ---- 6. Admin flow -------------------------------------------------------
    print("\n[6] Admin flow")
    # Create admin user directly in DB
    from app.auth.models import User
    from werkzeug.security import generate_password_hash
    admin = User(email="admin@test.com", password_hash=generate_password_hash("admin"),
                 full_name="Admin", role="admin")
    db.session.add(admin)
    db.session.commit()

    # Login as admin
    r = client.post("/api/auth/login", json={"email": "admin@test.com", "password": "admin"})
    check("Admin login → 200", r.status_code == 200)
    csrf_admin = r.get_json()["csrf_token"]

    # Learner cannot access admin
    client2 = app.test_client()
    client2.post("/api/auth/login", json={"email": "learner@test.com", "password": "pass123"})
    r = client2.get("/api/admin/logs")
    check("Learner GET /admin/logs → 403", r.status_code == 403)

    r = client2.get("/api/admin/users")
    check("Learner GET /admin/users → 403", r.status_code == 403)

    # Admin lists users
    r = client.get("/api/admin/users")
    check("Admin GET /admin/users → 200", r.status_code == 200)
    users_list = r.get_json()["users"]
    check("users list has ≥2 users", len(users_list) >= 2)
    check("users have email & role", all("email" in u and "role" in u for u in users_list))

    # Promote learner to teacher
    learner_id = User.query.filter_by(email="learner@test.com").first().id
    r = client.patch(f"/api/admin/users/{learner_id}/role",
                     json={"role": "teacher"},
                     headers={"X-CSRF-Token": csrf_admin})
    check("PATCH role → 200", r.status_code == 200)
    check("role changed to teacher", r.get_json()["user"]["role"] == "teacher")

    # Create course & assign teacher
    r = client.post("/api/admin/courses",
                    json={"title": "Python 101", "description": "Intro", "teacher_ids": [learner_id]},
                    headers={"X-CSRF-Token": csrf_admin})
    check("POST /admin/courses → 201", r.status_code == 201)
    course = r.get_json()["course"]
    check("course has teachers list", len(course["teachers"]) == 1)
    check("teacher name correct", course["teachers"][0]["full_name"] == "Learner One")

    # Audit logs
    r = client.get("/api/admin/logs")
    check("GET /admin/logs → 200", r.status_code == 200)
    logs = r.get_json()["logs"]
    check("audit logs recorded (≥2)", len(logs) >= 2)
    check("logs have actor_email", all("actor_email" in l for l in logs))

    # ---- 7. Decorator: require_course_scope ----------------------------------
    print("\n[7] require_course_scope decorator")

    # Login as teacher (learner@test.com is now teacher)
    client3 = app.test_client()
    r = client3.post("/api/auth/login", json={"email": "learner@test.com", "password": "pass123"})
    csrf_t = r.get_json()["csrf_token"]

    # Teacher accesses assigned course → OK
    r = client3.post(f"/api/courses/{course['id']}/test",
                     headers={"X-CSRF-Token": csrf_t})
    check("Teacher on assigned course → 200", r.status_code == 200)

    # Teacher accesses unassigned course → 403
    r = client3.post("/api/courses/9999/test",
                     headers={"X-CSRF-Token": csrf_t})
    check("Teacher on unassigned course → 403", r.status_code == 403)

    # ---- 8. JSON error format ------------------------------------------------
    print("\n[8] JSON error format (D8)")
    r = client.get("/api/nonexistent")
    check("404 returns JSON", r.content_type.startswith("application/json"))
    err = r.get_json()["error"]
    check("error has code", "code" in err)
    check("error has message", "message" in err)
    check("error has details", "details" in err)

    # ---- Summary -------------------------------------------------------------
    print(f"\n{'='*50}")
    print(f"  PASSED: {passed}  |  FAILED: {failed}")
    print(f"{'='*50}")
    if __name__ == "__main__":
        sys.exit(1 if failed else 0)
