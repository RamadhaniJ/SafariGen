"""
Error alerts: when the site crashes (a 500), the people in ERROR_ALERT_EMAILS get an email with
what failed and the full error (Django's AdminEmailHandler). The same error is sent at most once
every ERROR_ALERT_QUIET_MINUTES (default 15), across all server processes, so a crash that
repeats doesn't fill the inbox; the next email says how many were skipped.

Try it on the server:  manage.py send_test_alert
"""
import hashlib
import json
import os
import time
from pathlib import Path

from django.conf import settings
from django.utils.log import AdminEmailHandler


def _state_dir() -> Path:
    d = Path(getattr(settings, "ERROR_ALERT_STATE_DIR", "") or (Path(settings.BASE_DIR) / "error_alert_state"))
    d.mkdir(parents=True, exist_ok=True)
    return d


def signature(record) -> str:
    """Same place and same kind of error = same alert."""
    exc = record.exc_info[1] if record.exc_info else None
    where = f"{record.pathname}:{record.lineno}"
    if exc is not None and exc.__traceback__ is not None:
        tb = exc.__traceback__
        while tb.tb_next:
            tb = tb.tb_next
        where = f"{tb.tb_frame.f_code.co_filename}:{tb.tb_lineno}"
    kind = type(exc).__name__ if exc else record.levelname
    return hashlib.sha1(f"{kind}|{where}".encode()).hexdigest()[:16]


def should_send(sig: str, now: float = None) -> tuple[bool, int]:
    """(send it?, how many identical alerts were held back since the last one)."""
    now = time.time() if now is None else now
    quiet = 60 * float(getattr(settings, "ERROR_ALERT_QUIET_MINUTES", 15))
    path = _state_dir() / f"{sig}.json"
    try:
        state = json.loads(path.read_text())
    except (OSError, ValueError):
        state = {"last": 0, "skipped": 0}
    if now - state.get("last", 0) < quiet:
        state["skipped"] = state.get("skipped", 0) + 1
        path.write_text(json.dumps(state))
        return False, 0
    skipped = state.get("skipped", 0)
    path.write_text(json.dumps({"last": now, "skipped": 0}))
    return True, skipped


class ThrottledAdminEmailHandler(AdminEmailHandler):
    def emit(self, record):
        if not settings.ADMINS:
            return
        try:
            send, skipped = should_send(signature(record))
        except OSError:
            send, skipped = True, 0          # can't keep count: better one email too many
        if not send:
            return
        if skipped:
            record.msg = f"{record.msg}\n(The same error happened {skipped} more time(s) since the last alert.)"
        super().emit(record)
