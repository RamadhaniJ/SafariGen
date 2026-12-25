"""Send a test error alert to ERROR_ALERT_EMAILS, to check that alerts arrive.

    manage.py send_test_alert
"""
from django.conf import settings
from django.core.mail import mail_admins
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Email a test error alert to ERROR_ALERT_EMAILS."

    def handle(self, *args, **options):
        if not settings.ADMINS:
            raise CommandError("ERROR_ALERT_EMAILS is empty: nobody would get alerts.")
        mail_admins(
            "Test alert",
            "This is a test. When the site crashes (an error 500) you get an email like this one, "
            "with the page that failed and the full error.",
            fail_silently=False,
        )
        self.stdout.write(f"Sent to {len(settings.ADMINS)} address(es).")
