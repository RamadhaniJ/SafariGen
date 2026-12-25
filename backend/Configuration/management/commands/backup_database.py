"""
Nightly database backup (run by cron on the server, see CLAUDE.md → Backups).

1. Copies the live SQLite database safely while the site runs (sqlite3 .backup) and checks the copy.
2. Saves it compressed as BACKUP_DIR/db-YYYY-MM-DD-HHMM.sqlite3.gz and keeps BACKUP_KEEP_DAYS (14) days of them.
   The owner's Mac pulls this folder and the uploaded files (media/) every day, so copies also live off the server.
3. Emails the compressed copy to BACKUP_EMAIL (if set), so there's a copy even when the Mac is off.
If anything fails, ERROR_ALERT_EMAILS get an email saying so.

    manage.py backup_database [--no-email]
"""
import gzip
import shutil
import sqlite3
import tempfile
import time
import traceback
from datetime import datetime, timezone
from pathlib import Path

from django.conf import settings
from django.core.mail import EmailMessage, mail_admins
from django.core.management.base import BaseCommand, CommandError
from django.db import connection

MAX_EMAIL_BYTES = 20 * 1024 * 1024      # Gmail refuses attachments over 25 MB


def _counts(db_path):
    con = sqlite3.connect(db_path)
    out = {}
    for label, table in [("companies", "Users_company"), ("clients", "Clients_clientinformation"),
                         ("quote versions", "Itinerary_itineraryversion"), ("users", "Users_customusermodel")]:
        try:
            out[label] = con.execute(f'SELECT COUNT(*) FROM "{table}"').fetchone()[0]
        except sqlite3.Error:
            pass
    con.close()
    return out


def make_backup(backup_dir: Path, keep_days: int) -> tuple[Path, dict]:
    db_path = Path(settings.DATABASES["default"]["NAME"])
    if connection.vendor != "sqlite":
        raise CommandError("backup_database only knows SQLite.")
    backup_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y-%m-%d-%H%M")
    target = backup_dir / f"db-{stamp}.sqlite3.gz"

    with tempfile.TemporaryDirectory() as tmp:
        copy = Path(tmp) / "db.sqlite3"
        src = sqlite3.connect(db_path)
        dst = sqlite3.connect(copy)
        src.backup(dst)
        dst.close()
        src.close()
        check = sqlite3.connect(copy).execute("PRAGMA integrity_check").fetchone()[0]
        if check != "ok":
            raise CommandError(f"The backup copy failed its check: {check}")
        info = {"size_raw": copy.stat().st_size, "counts": _counts(copy)}
        partial = target.with_suffix(".partial")
        with open(copy, "rb") as f_in, gzip.open(partial, "wb", compresslevel=9) as f_out:
            shutil.copyfileobj(f_in, f_out)
        partial.rename(target)
    info["size_gz"] = target.stat().st_size

    # Keep the last keep_days days of nightly copies (only files this command made).
    cutoff = time.time() - keep_days * 86400
    for old in backup_dir.glob("db-*.sqlite3.gz"):
        if old != target and old.stat().st_mtime < cutoff:
            old.unlink()
    return target, info


class Command(BaseCommand):
    help = "Back up the database (compressed, checked), keep 14 days, and email it to BACKUP_EMAIL."

    def add_arguments(self, parser):
        parser.add_argument("--no-email", action="store_true", help="Don't email the copy.")

    def handle(self, *args, **options):
        backup_dir = Path(getattr(settings, "BACKUP_DIR"))
        keep = int(getattr(settings, "BACKUP_KEEP_DAYS", 14))
        try:
            target, info = make_backup(backup_dir, keep)
            self.stdout.write(f"Saved {target} ({info['size_gz']:,} bytes)")
            to = [a.strip() for a in (getattr(settings, "BACKUP_EMAIL", "") or "").split(",") if a.strip()]
            if to and not options["no_email"]:
                self._email(target, info, to)
                self.stdout.write(f"Emailed to {len(to)} address(es)")
        except Exception:
            err = traceback.format_exc()
            self.stderr.write(err)
            mail_admins("Nightly database backup FAILED", f"The nightly backup didn't finish.\n\n{err}", fail_silently=True)
            raise

    def _email(self, target, info, to):
        day = datetime.now(timezone.utc).strftime("%d %b %Y")
        counts = ", ".join(f"{v} {k}" for k, v in info["counts"].items())
        body = (f"Nightly SafariGen database backup, {day}.\n\n"
                f"Checked: OK. Contains {counts}.\n"
                f"Size: {info['size_gz'] / 1024:,.0f} KB compressed ({info['size_raw'] / 1024:,.0f} KB unpacked).\n\n"
                "Keep this email: it is a full copy of the database (guests' names and emails included), so don't "
                "forward it. Uploaded photos and documents aren't in it; they're copied to your Mac each day.\n"
                "To restore: unpack the attachment (double-click it on a Mac); the file inside is the database (db.sqlite3).")
        msg = EmailMessage(f"SafariGen backup {day}", body, settings.DEFAULT_FROM_EMAIL, to)
        if info["size_gz"] <= MAX_EMAIL_BYTES:
            msg.attach(target.name, target.read_bytes(), "application/gzip")
        else:
            msg.body += "\n\nThe file is too big to email this time; it's on the server and on your Mac."
        msg.send(fail_silently=False)
