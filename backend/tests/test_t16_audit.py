"""T1.6 static audit: migration graph and secret environment variables.

Chạy nhanh (không cần Docker):

    python backend/tests/test_t16_audit.py
"""

import os
import re
import subprocess
import sys
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
FRONTEND = ROOT / "frontend"
sys.path.insert(0, str(BACKEND))

from alembic.script import ScriptDirectory  # noqa: E402


EXPECTED_CHAIN = [
    "001_core_tables",
    "002_learning_tables",
    "003",
    "004_enrollment_requests",
    "005_lecture_completions",
    "006_quiz_timer_and_moderation",
    "007_lecture_chapters",
    "008_quiz_chapter_and_due_date",
    "009_course_materials",
    "010_security_and_study_tracking",
    "011_user_ban_status",
]


class T16MigrationAndSecretAudit(unittest.TestCase):
    def test_migrations_form_one_linear_conflict_free_chain(self):
        script = ScriptDirectory(str(BACKEND / "migrations"))
        heads = script.get_heads()
        self.assertEqual(heads, [EXPECTED_CHAIN[-1]])

        revisions = {rev.revision: rev for rev in script.walk_revisions()}
        self.assertEqual(set(revisions), set(EXPECTED_CHAIN))
        self.assertEqual(
            [(child, child.down_revision) for child in revisions.values()
             if isinstance(child.down_revision, tuple)],
            [],
            "Không được có merge revision gây nhánh migration",
        )

        # Mỗi revision chỉ có tối đa 1 revision con -> không phân nhánh.
        parents = {rev.revision: rev.down_revision for rev in revisions.values()}
        roots = [rev for rev, parent in parents.items() if parent is None]
        self.assertEqual(roots, [EXPECTED_CHAIN[0]])
        for parent in parents.values():
            if parent is not None:
                self.assertIn(parent, revisions)
        child_counts = {}
        for parent in parents.values():
            if parent:
                child_counts[parent] = child_counts.get(parent, 0) + 1
        self.assertTrue(all(count == 1 for count in child_counts.values()))

        # Đi ngược từ head phải đi đúng thứ tự tuyến tính.
        chain = []
        current = heads[0]
        while current:
            chain.append(current)
            current = revisions[current].down_revision
        self.assertEqual(list(reversed(chain)), EXPECTED_CHAIN)

    def test_env_files_are_ignored_and_never_tracked(self):
        gitignore = (ROOT / ".gitignore").read_text(encoding="utf-8")
        self.assertIn(".env", gitignore.splitlines())

        result = subprocess.run(
            ["git", "ls-files", "--error-unmatch", ".env"],
            cwd=ROOT,
            capture_output=True,
            text=True,
        )
        self.assertNotEqual(result.returncode, 0, ".env không được commit vào Git")

        ignored = subprocess.run(
            ["git", "check-ignore", ".env"],
            cwd=ROOT,
            capture_output=True,
            text=True,
        )
        self.assertEqual(ignored.returncode, 0, ".env phải nằm trong .gitignore")

    def test_env_example_only_contains_placeholders(self):
        content = (ROOT / ".env.example").read_text(encoding="utf-8")
        values = {}
        for line in content.splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip()

        for key in ("POSTGRES_PASSWORD", "SECRET_KEY", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"):
            self.assertIn(key, values)
        self.assertTrue(
            any(marker in values["SECRET_KEY"].lower() for marker in ("your_", "thay-doi", "change"))
        )
        self.assertTrue(
            any(marker in values["LIVEKIT_API_KEY"].lower() for marker in ("your_", "change"))
        )
        self.assertTrue(
            any(marker in values["LIVEKIT_API_SECRET"].lower() for marker in ("your_", "change"))
        )

    def test_frontend_does_not_receive_server_secrets(self):
        forbidden = (
            "LIVEKIT_API_SECRET",
            "LIVEKIT_API_KEY",
            "SECRET_KEY",
            "POSTGRES_PASSWORD",
            "DATABASE_URL",
        )
        source_files = [
            p for p in FRONTEND.rglob("*")
            if p.is_file()
            and "node_modules" not in p.parts
            and "dist" not in p.parts
            and p.suffix.lower() in {".js", ".jsx", ".ts", ".tsx", ".json", ".html", ".css", ".conf"}
        ]
        for path in source_files:
            text = path.read_text(encoding="utf-8", errors="ignore")
            for secret_name in forbidden:
                self.assertNotIn(
                    secret_name,
                    text,
                    f"Frontend không được chứa biến bí mật {secret_name}: {path}",
                )

    def test_prod_compose_requires_secrets_and_secure_cookie(self):
        content = (ROOT / "docker-compose.prod.yml").read_text(encoding="utf-8")
        self.assertRegex(content, r"\$\{SECRET_KEY:\?")
        self.assertRegex(content, r"\$\{POSTGRES_PASSWORD:\?")
        self.assertIn("SESSION_COOKIE_SECURE", content)
        self.assertIn("VITE_USE_MOCK: \"false\"", content)

    def test_production_rejects_placeholder_secret_key(self):
        from app import create_app

        for weak in ("", "dev-secret-key", "thay-doi-chuoi-bi-mat-nay-khi-chay-that", "short"):
            with mock.patch.dict(
                os.environ,
                {"FLASK_ENV": "production", "SECRET_KEY": weak},
                clear=False,
            ):
                with self.assertRaises(RuntimeError):
                    create_app()

        with mock.patch.dict(
            os.environ,
            {
                "FLASK_ENV": "production",
                "SECRET_KEY": "x" * 32,
                "DATABASE_URL": "sqlite://",
            },
            clear=False,
        ):
            app = create_app()
            self.assertEqual(app.config["SECRET_KEY"], "x" * 32)


if __name__ == "__main__":
    unittest.main(verbosity=2)
