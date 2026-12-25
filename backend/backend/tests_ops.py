"""Error alerts (backend/error_alerts.py) and the nightly backup (Configuration backup_database)."""
import gzip
import sqlite3
import tempfile
from pathlib import Path

from django.core import mail
from django.core.management import call_command
from django.test import TestCase, override_settings

from backend.error_alerts import should_send

MAILERS = {"default": {"BACKEND": "django.core.mail.backends.locmem.EmailBackend"}}


class ErrorAlertTests(TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def test_same_error_is_sent_once_per_quiet_period(self):
        with override_settings(ERROR_ALERT_STATE_DIR=self.tmp.name, ERROR_ALERT_QUIET_MINUTES=15):
            self.assertEqual(should_send("abc", now=1000), (True, 0))
            self.assertEqual(should_send("abc", now=1060), (False, 0))
            self.assertEqual(should_send("abc", now=1120), (False, 0))
            self.assertEqual(should_send("other", now=1120), (True, 0))
            self.assertEqual(should_send("abc", now=1000 + 16 * 60), (True, 2))   # tells how many were held back

    def test_a_crash_emails_the_alert_address(self):
        from django.urls import path
        from backend import urls as root

        def boom(request):
            raise RuntimeError("kaboom")

        root.urlpatterns.append(path("__test_boom__/", boom))
        self.addCleanup(root.urlpatterns.pop)
        with override_settings(ADMINS=["owner@example.com"], MAILERS=MAILERS, DEBUG=False,
                               ERROR_ALERT_STATE_DIR=self.tmp.name, ALLOWED_HOSTS=["*"]):
            self.client.raise_request_exception = False
            for _ in range(3):
                r = self.client.get("/__test_boom__/")
                self.assertEqual(r.status_code, 500)
        self.assertEqual(len(mail.outbox), 1)                     # 3 crashes, 1 email
        self.assertEqual(mail.outbox[0].to, ["owner@example.com"])
        self.assertIn("kaboom", mail.outbox[0].body)

    def test_no_address_no_email(self):
        with override_settings(ADMINS=[], MAILERS=MAILERS):
            with self.assertRaises(Exception):
                call_command("send_test_alert")
        self.assertEqual(len(mail.outbox), 0)


class BackupTests(TestCase):
    def test_backup_is_checked_compressed_and_emailed(self):
        with tempfile.TemporaryDirectory() as d, tempfile.TemporaryDirectory() as dbdir:
            db = Path(dbdir) / "live.sqlite3"
            con = sqlite3.connect(db)
            con.execute('CREATE TABLE "Users_company" (id INTEGER)')
            con.execute('INSERT INTO "Users_company" VALUES (1), (2)')
            con.commit()
            con.close()
            old = Path(d) / "db-2000-01-01-0000.sqlite3.gz"
            old.write_bytes(b"x")
            import os
            os.utime(old, (0, 0))
            other = Path(d) / "keep-me.txt"
            other.write_text("not ours")
            from django.db import connection
            name = connection.settings_dict["NAME"]
            with override_settings(BACKUP_DIR=d, BACKUP_EMAIL="owner@example.com", MAILERS=MAILERS,
                                   DATABASES={"default": {**connection.settings_dict, "NAME": str(db)}}):
                call_command("backup_database")
            made = sorted(Path(d).glob("db-*.sqlite3.gz"))
            self.assertEqual(len(made), 1)                         # the 2000 copy was past 14 days
            self.assertTrue(other.exists())                        # other files are never touched
            raw = gzip.decompress(made[0].read_bytes())
            self.assertTrue(raw.startswith(b"SQLite format 3"))
            self.assertEqual(len(mail.outbox), 1)
            self.assertIn("2 companies", mail.outbox[0].body)
            self.assertEqual(mail.outbox[0].attachments[0][0], made[0].name)
            self.assertNotEqual(name, str(db))
