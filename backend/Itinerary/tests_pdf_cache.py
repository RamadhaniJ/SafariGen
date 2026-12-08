"""
Tests for saved guest-itinerary PDFs (Itinerary/pdf_cache.py).

The real renderer (headless Chromium) is replaced by a fake so these run in
milliseconds. Run with:
    cd backend && .venv/bin/python manage.py test Itinerary.tests_pdf_cache
"""

import os
import shutil
import tempfile
import threading
import time
from datetime import date
from pathlib import Path
from unittest.mock import patch

from django.test import Client, TestCase, override_settings

from Accommodation.models import AccommodationImages
from Users.models import Company
from Itinerary import pdf_cache
from Itinerary.tests import (
    make_accommodation, make_client_request, make_day, make_destination, make_version,
)


class FakeRenderer:
    """Stands in for render_itinerary_pdf: counts calls, returns distinct bytes."""

    def __init__(self, delay=0.0):
        self.calls = 0
        self.delay = delay
        self.lock = threading.Lock()

    def __call__(self, version):
        with self.lock:
            self.calls += 1
            n = self.calls
        if self.delay:
            time.sleep(self.delay)
        return f"%PDF-fake render {n}".encode()


class PdfCacheTestBase(TestCase):

    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="pdfcache-test-")
        self.addCleanup(shutil.rmtree, self.tmp, ignore_errors=True)
        override = override_settings(PDF_CACHE_DIR=self.tmp, PDF_CACHE_MAX_AGE_HOURS=168,
                                     PDF_CACHE_VERSION="1", PDF_PREBUILD_ENABLED=False)
        override.enable()
        self.addCleanup(override.disable)

        self.renderer = FakeRenderer()
        p = patch("Itinerary.pdf_view.render_itinerary_pdf", side_effect=self._render)
        p.start()
        self.addCleanup(p.stop)

        self.req = make_client_request(start=date(2026, 7, 10), travellers=[("ADULT", 2, False)])
        # The preview page currently crashes for clients without a company.
        self.req.client_requested.company = Company.objects.create(name="Test Safaris Ltd")
        self.req.client_requested.save()
        self.version = make_version(self.req)
        self.dest = make_destination("Serengeti", "Park")
        self.lodge = make_accommodation("Lodge", destination=self.dest)
        self.day = make_day(self.version, 1, 2, self.dest, self.lodge)

    def _render(self, version):
        return self.renderer(version)

    def pdf_files(self):
        return sorted(p.name for p in Path(self.tmp).glob("*.pdf"))


class GetOrRenderTests(PdfCacheTestBase):

    def test_first_download_renders_and_saves(self):
        self.assertEqual(pdf_cache.get_or_render(self.version), b"%PDF-fake render 1")
        self.assertEqual(self.renderer.calls, 1)
        self.assertEqual(len(self.pdf_files()), 1)
        self.assertTrue(self.pdf_files()[0].startswith(str(self.version.id)))

    def test_second_download_uses_saved_copy(self):
        pdf_cache.get_or_render(self.version)
        self.assertEqual(pdf_cache.get_or_render(self.version), b"%PDF-fake render 1")
        self.assertEqual(self.renderer.calls, 1)

    def test_editing_the_day_makes_a_new_pdf_and_removes_the_old_one(self):
        pdf_cache.get_or_render(self.version)
        self.day.nights_number = 3
        self.day.save()
        self.assertEqual(pdf_cache.get_or_render(self.version), b"%PDF-fake render 2")
        self.assertEqual(len(self.pdf_files()), 1)

    def test_changes_that_appear_in_the_pdf_invalidate_it(self):
        changes = [
            lambda: self.req.client_requested.save(),              # client renamed etc.
            lambda: self.req.save(),                               # tour request edited
            lambda: self.version.save(),                           # version status/details
            lambda: self.lodge.save(),                             # lodge edited
            lambda: self.dest.save(),                              # destination edited
            lambda: AccommodationImages.objects.create(            # lodge photo added
                accommodation=self.lodge, images="x.jpg", tag="ROOM"),
        ]
        fp = pdf_cache.fingerprint(self.version)
        for change in changes:
            time.sleep(0.002)  # make sure updated_at moves on
            change()
            self.version.refresh_from_db()
            new_fp = pdf_cache.fingerprint(self.version)
            self.assertNotEqual(new_fp, fp)
            fp = new_fp

    def test_cache_version_setting_rebuilds_everything(self):
        pdf_cache.get_or_render(self.version)
        with override_settings(PDF_CACHE_VERSION="2"):
            self.assertEqual(pdf_cache.get_or_render(self.version), b"%PDF-fake render 2")

    def test_saved_copy_expires(self):
        pdf_cache.get_or_render(self.version)
        old = time.time() - 8 * 24 * 3600
        for f in Path(self.tmp).glob("*.pdf"):
            os.utime(f, (old, old))
        pdf_cache.get_or_render(self.version)
        self.assertEqual(self.renderer.calls, 2)

    def test_failed_render_saves_nothing_and_releases_lock(self):
        with patch("Itinerary.pdf_view.render_itinerary_pdf", side_effect=RuntimeError("boom")):
            with self.assertRaises(RuntimeError):
                pdf_cache.get_or_render(self.version)
        self.assertEqual(self.pdf_files(), [])
        self.assertEqual(list(Path(self.tmp).glob("*.lock")), [])
        self.assertEqual(pdf_cache.get_or_render(self.version), b"%PDF-fake render 1")

    def test_download_waits_for_render_already_in_progress(self):
        # Threads can't see this test's uncommitted rows, so fix the fingerprint.
        self.enterContext(patch("Itinerary.pdf_cache.fingerprint", return_value="fixedfp"))
        self.renderer.delay = 0.5
        results = []
        threads = [threading.Thread(target=lambda: results.append(pdf_cache.get_or_render(self.version)))
                   for _ in range(3)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        self.assertEqual(self.renderer.calls, 1)
        self.assertEqual(results, [b"%PDF-fake render 1"] * 3)

    def test_stale_lock_from_crashed_render_is_ignored(self):
        _, lock = pdf_cache._paths(self.version.id, pdf_cache.fingerprint(self.version))
        lock.touch()
        old = time.time() - pdf_cache.LOCK_STALE_SECONDS - 5
        os.utime(lock, (old, old))
        self.assertEqual(pdf_cache.get_or_render(self.version), b"%PDF-fake render 1")


class BackgroundPrebuildTests(PdfCacheTestBase):
    # A real background thread can't see this test's uncommitted rows, so these
    # tests capture the thread's work function and run it in the test itself.

    def run_warm(self):
        with patch("Itinerary.pdf_cache.threading.Thread") as fake_thread, \
             patch("Itinerary.pdf_cache.connections.close_all"):
            pdf_cache.warm_in_background(self.version.id)
            target = fake_thread.call_args.kwargs["target"]
        target()

    def test_prebuild_saves_pdf_then_download_is_instant(self):
        self.run_warm()
        self.assertEqual(self.renderer.calls, 1)
        self.assertEqual(pdf_cache.get_or_render(self.version), b"%PDF-fake render 1")
        self.assertEqual(self.renderer.calls, 1)

    def test_prebuild_skips_when_already_saved(self):
        pdf_cache.get_or_render(self.version)
        self.run_warm()
        self.assertEqual(self.renderer.calls, 1)

    def test_prebuild_skips_when_render_in_progress(self):
        _, lock = pdf_cache._paths(self.version.id, pdf_cache.fingerprint(self.version))
        lock.touch()
        self.run_warm()
        self.assertEqual(self.renderer.calls, 0)

    def test_prebuild_errors_are_logged_not_raised(self):
        with patch("Itinerary.pdf_view.render_itinerary_pdf", side_effect=RuntimeError("boom")), \
             self.assertLogs("Itinerary.pdf_cache", level="ERROR"):
            self.run_warm()

    def test_schedule_warm_respects_setting(self):
        with patch("Itinerary.pdf_cache.warm_in_background") as warm:
            with override_settings(PDF_PREBUILD_ENABLED=False), self.captureOnCommitCallbacks(execute=True):
                pdf_cache.schedule_warm(self.version.id)
            warm.assert_not_called()
            with override_settings(PDF_PREBUILD_ENABLED=True), self.captureOnCommitCallbacks(execute=True):
                pdf_cache.schedule_warm(self.version.id)
            warm.assert_called_once_with(self.version.id)


class DownloadEndpointTests(PdfCacheTestBase):

    def url(self, client_id=None):
        return f"/api/itinerary/view/pdf/{client_id or self.req.id}/{self.version.id}/"

    def test_download_returns_pdf_attachment(self):
        r = Client().get(self.url())
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r["Content-Type"], "application/pdf")
        self.assertIn('attachment; filename="Test Safari.pdf"', r["Content-Disposition"])
        self.assertEqual(r.content, b"%PDF-fake render 1")

    def test_repeat_download_does_not_render_again(self):
        Client().get(self.url())
        Client().get(self.url())
        self.assertEqual(self.renderer.calls, 1)

    def test_wrong_client_is_404(self):
        other = make_client_request(travellers=[("ADULT", 1, False)])
        self.assertEqual(Client().get(self.url(client_id=other.id)).status_code, 404)

    def test_render_failure_is_500_json(self):
        with patch("Itinerary.pdf_view.render_itinerary_pdf", side_effect=RuntimeError("boom")):
            r = Client().get(self.url())
        self.assertEqual(r.status_code, 500)
        self.assertIn("PDF generation failed", r.json()["error"])

    def test_opening_preview_schedules_prebuild_but_renderer_visit_does_not(self):
        preview = f"/api/itinerary/preview/client/safari/data/{self.req.id}/{self.version.id}/"
        with patch("Itinerary.views.schedule_warm") as warm:
            Client().get(preview, HTTP_USER_AGENT="Mozilla/5.0 Safari/605")
            warm.assert_called_once_with(self.version.id)
            warm.reset_mock()
            Client().get(preview, HTTP_USER_AGENT="Mozilla/5.0 HeadlessChrome/151.0")
            warm.assert_not_called()


class PreviewRouteMapDataTests(PdfCacheTestBase):
    """The guest page's animated route map needs each destination's coordinates."""

    def test_preview_includes_destination_coordinates_and_type(self):
        self.dest.location_latitude = "-2.333333"
        self.dest.location_longitude = "34.833333"
        self.dest.save()
        url = f"/api/itinerary/preview/client/safari/data/{self.req.id}/{self.version.id}/"
        with patch("Itinerary.views.schedule_warm"):
            data = Client().get(url).json()
        info = data["itinerary"]["days"][0]["destination_info"]
        self.assertEqual(info["destination_type"], "Park")
        self.assertAlmostEqual(info["latitude"], -2.333333)
        self.assertAlmostEqual(info["longitude"], 34.833333)

    def test_missing_coordinates_are_null(self):
        url = f"/api/itinerary/preview/client/safari/data/{self.req.id}/{self.version.id}/"
        with patch("Itinerary.views.schedule_warm"):
            info = Client().get(url).json()["itinerary"]["days"][0]["destination_info"]
        self.assertIsNone(info["latitude"])
        self.assertIsNone(info["longitude"])


class PreviewCompanyDetailsTests(PdfCacheTestBase):
    """Guests see the company's own contact details and social links."""

    def test_preview_includes_company_address_whatsapp_and_socials(self):
        company = self.req.client_requested.company
        company.address = "Sekei Rd, Arusha"
        company.whatsapp_number = "+255 700 111 222"
        company.instagram_url = "https://instagram.com/testsafaris"
        company.save()
        url = f"/api/itinerary/preview/client/safari/data/{self.req.id}/{self.version.id}/"
        with patch("Itinerary.views.schedule_warm"):
            info = Client().get(url).json()["itinerary"]["client_info"]
        self.assertEqual(info["company_address"], "Sekei Rd, Arusha")
        self.assertEqual(info["company_whatsapp"], "+255 700 111 222")
        self.assertEqual(info["company_socials"], [
            {"name": "Instagram", "url": "https://instagram.com/testsafaris", "handle": "@testsafaris"},
        ])

    def test_preview_includes_company_brand_colours(self):
        company = self.req.client_requested.company
        url = f"/api/itinerary/preview/client/safari/data/{self.req.id}/{self.version.id}/"
        with patch("Itinerary.views.schedule_warm"):
            info = Client().get(url).json()["itinerary"]["client_info"]
        self.assertEqual(info["company_brand_primary"], "")      # not set: page uses its default look
        company.brand_primary_color = "#123456"
        company.brand_secondary_color = "#ABCDEF"
        company.save()
        with patch("Itinerary.views.schedule_warm"):
            info = Client().get(url).json()["itinerary"]["client_info"]
        self.assertEqual(info["company_brand_primary"], "#123456")
        self.assertEqual(info["company_brand_secondary"], "#ABCDEF")

    def test_preview_includes_company_quote_style(self):
        company = self.req.client_requested.company
        url = f"/api/itinerary/preview/client/safari/data/{self.req.id}/{self.version.id}/"
        with patch("Itinerary.views.schedule_warm"):
            info = Client().get(url).json()["itinerary"]["client_info"]
        self.assertEqual(info["company_quote_style"], "dusk")
        company.quote_style = "clean"
        company.save()
        with patch("Itinerary.views.schedule_warm"):
            info = Client().get(url).json()["itinerary"]["client_info"]
        self.assertEqual(info["company_quote_style"], "clean")

    def test_editing_company_details_rebuilds_the_saved_pdf(self):
        pdf_cache.get_or_render(self.version)
        company = self.req.client_requested.company
        time.sleep(0.002)
        company.facebook_url = "https://facebook.com/testsafaris"
        company.save()
        pdf_cache.get_or_render(self.version)
        self.assertEqual(self.renderer.calls, 2)


class StyleSampleTests(PdfCacheTestBase):
    """Style design page: finds one real quote of the company to preview the styles with."""

    def setUp(self):
        super().setUp()
        from rest_framework.test import APIClient
        from Users.models import CustomUserModel
        self.owner = CustomUserModel.objects.create_user(
            email="owner@styles.test", password="x-Strong-pass-123", full_name="Owner", role="MANAGER", is_active=True
        )
        self.company = self.req.client_requested.company
        self.company.owner = self.owner
        self.company.save()
        self.api = APIClient()
        self.api.force_authenticate(self.owner)

    def url(self, company_id):
        return f"/api/itinerary/style-sample/{company_id}/"

    def test_owner_gets_a_current_quote(self):
        r = self.api.get(self.url(self.company.id))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["sample"]["version_id"], str(self.version.id))
        self.assertEqual(r.json()["sample"]["client_id"], str(self.req.id))

    def test_company_without_quotes_gets_none(self):
        other = Company.objects.create(name="Empty Ltd", owner=self.owner)
        r = self.api.get(self.url(other.id))
        self.assertEqual(r.status_code, 200)
        self.assertIsNone(r.json()["sample"])

    def test_other_managers_company_is_hidden(self):
        from rest_framework.test import APIClient
        from Users.models import CustomUserModel
        intruder = CustomUserModel.objects.create_user(
            email="intruder@styles.test", password="x-Strong-pass-123", full_name="X", role="MANAGER", is_active=True
        )
        api = APIClient()
        api.force_authenticate(intruder)
        self.assertEqual(api.get(self.url(self.company.id)).status_code, 404)


class PreviewEditTests(PdfCacheTestBase):
    """Preview & Edit (quote builder step 3): this quote's own texts and photos."""

    def setUp(self):
        super().setUp()
        from rest_framework.test import APIClient
        from Users.models import CustomUserModel
        from Destinations.models import DestinationImage, DestinationDescription
        self.staff = CustomUserModel.objects.create_user(
            email="staff@edit.test", password="x-Strong-pass-123", full_name="Staff", role="STAFF", is_active=True
        )
        self.staff.companies.add(self.req.client_requested.company)
        self.api = APIClient()
        self.api.force_authenticate(self.staff)
        self.dest.featured_img = "featuredImg/main.jpg"
        self.dest.save()
        DestinationImage.objects.create(destination=self.dest, images="destination/lions.jpg")
        DestinationDescription.objects.create(destination=self.dest, content="Library story.")
        AccommodationImages.objects.create(accommodation=self.lodge, images="AccommodationImgs/tent.jpg", tag="ROOM")
        self.url = f"/api/itinerary/content/{self.version.id}/"

    def guest_page(self):
        url = f"/api/itinerary/preview/client/safari/data/{self.req.id}/{self.version.id}/"
        with patch("Itinerary.views.schedule_warm"):
            return Client().get(url).json()

    def save(self, payload):
        with patch("Itinerary.views.schedule_warm"):
            return self.api.put(self.url, payload, format="json")

    def test_get_lists_library_choices(self):
        data = self.api.get(self.url).json()
        day = data["days"][0]
        self.assertEqual(day["story_options"], ["Library story."])
        self.assertEqual([p["path"] for p in day["photo_options"]], ["featuredImg/main.jpg", "destination/lions.jpg"])
        self.assertIn("AccommodationImgs/tent.jpg", [p["path"] for p in day["lodge_photo_options"]])
        self.assertEqual(day["edit"]["story"], "")

    def test_saved_edits_reach_the_guest_page(self):
        r = self.save({
            "tour_title": "Big Cats Safari",
            "cover": {"intro": "Dear Ann, here is your trip.", "photo": "featuredImg/main.jpg"},
            "days": {"1": {"story": "Our own words.", "photos": ["destination/lions.jpg", "featuredImg/main.jpg"],
                           "lodge_text": "Tents by the river.", "lodge_photos": ["AccommodationImgs/tent.jpg"]}},
        })
        self.assertEqual(r.status_code, 200, r.content)
        page = self.guest_page()
        info = page["itinerary"]["client_info"]
        self.assertEqual(info["tour_title"], "Big Cats Safari")
        self.assertEqual(info["cover_intro"], "Dear Ann, here is your trip.")
        self.assertTrue(page["hero_image"].endswith("featuredImg/main.jpg"))
        day = page["itinerary"]["days"][0]
        self.assertEqual(day["destination_description"], "Our own words.")
        self.assertTrue(day["destination_info"]["featured_image"].endswith("destination/lions.jpg"))
        self.assertTrue(day["destination_images"][0].endswith("featuredImg/main.jpg"))
        self.assertEqual(day["accommodation_description"], "Tents by the river.")
        self.assertTrue(day["accommodation_info"]["featured_image"].endswith("AccommodationImgs/tent.jpg"))
        self.req.refresh_from_db()
        self.assertEqual(self.req.tour_title, "Big Cats Safari")

    def test_photo_outside_the_library_is_refused(self):
        r = self.save({"days": {"1": {"photos": ["https://evil.example/x.jpg"]}}})
        self.assertEqual(r.status_code, 400)
        r = self.save({"cover": {"photo": "../../secret.jpg"}})
        self.assertEqual(r.status_code, 400)
        self.version.refresh_from_db()
        self.assertEqual(self.version.content_edits, {})

    def test_edit_is_dropped_when_the_day_changes_destination(self):
        self.save({"days": {"1": {"story": "Serengeti words."}}})
        other = make_destination("Tarangire", "Park")
        self.day.destination = other
        self.day.save()
        day = self.guest_page()["itinerary"]["days"][0]
        self.assertNotEqual(day["destination_description"], "Serengeti words.")

    def test_saving_changes_the_pdf_fingerprint(self):
        before = pdf_cache.fingerprint(self.version)
        self.save({"days": {"1": {"story": "New words."}}})
        self.version.refresh_from_db()
        self.assertNotEqual(before, pdf_cache.fingerprint(self.version))

    def test_staff_of_another_company_get_404(self):
        from rest_framework.test import APIClient
        from Users.models import CustomUserModel
        other = CustomUserModel.objects.create_user(
            email="other@edit.test", password="x-Strong-pass-123", full_name="O", role="STAFF", is_active=True
        )
        other.companies.add(Company.objects.create(name="Other Ltd"))
        api = APIClient()
        api.force_authenticate(other)
        self.assertEqual(api.get(self.url).status_code, 404)


@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
                   MAILERS={"default": {"BACKEND": "django.core.mail.backends.locmem.EmailBackend"}},
                   DEFAULT_FROM_EMAIL="SafariGen <noreply@safarigen.test>",
                   FRONTEND_URL="https://app.example.test")
class ConfirmBookingTests(PdfCacheTestBase):
    """Guest clicks Confirm booking: quote accepted, company and guest emailed once."""

    def setUp(self):
        super().setUp()
        from Users.models import CustomUserModel
        self.staff = CustomUserModel.objects.create_user(
            email="maker@co.test", password="x-Strong-pass-123", full_name="Maker", role="STAFF", is_active=True
        )
        self.version.created_by = self.staff
        self.version.status = "SENT"
        self.version.save()
        company = self.req.client_requested.company
        company.email = "bookings@co.test"
        company.save()
        self.url = f"/api/itinerary/confirm-booking/{self.req.id}/{self.version.id}/"

    def post(self):
        from django.core import mail
        mail.outbox = []
        return Client().post(self.url)

    def test_confirm_marks_accepted_and_emails_company_and_guest(self):
        from django.core import mail
        r = self.post()
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["status"], "confirmed")
        self.version.refresh_from_db()
        self.assertEqual(self.version.status, "ACCEPTED")
        self.assertEqual(len(mail.outbox), 2)
        company_mail, guest_mail = mail.outbox
        self.assertEqual(company_mail.to, ["bookings@co.test"])
        self.assertEqual(company_mail.cc, ["maker@co.test"])
        self.assertEqual(company_mail.reply_to, [self.req.client_requested.email])
        self.assertIn("Booking confirmed", company_mail.subject)
        self.assertIn(f"https://app.example.test/preview/safari/itinerary/{self.req.id}/{self.version.id}", company_mail.body)
        self.assertEqual(guest_mail.to, [self.req.client_requested.email])
        self.assertEqual(guest_mail.reply_to, ["bookings@co.test"])
        self.assertIn("Test Safaris Ltd", guest_mail.from_email)

    def test_second_click_sends_nothing(self):
        from django.core import mail
        self.post()
        r = self.post()
        self.assertEqual(r.json()["status"], "already_confirmed")
        self.assertEqual(len(mail.outbox), 0)

    def test_company_without_email_uses_owner(self):
        from django.core import mail
        from Users.models import CustomUserModel
        company = self.req.client_requested.company
        company.email = ""
        company.owner = CustomUserModel.objects.create_user(
            email="owner@co.test", password="x-Strong-pass-123", full_name="Owner", role="MANAGER", is_active=True
        )
        company.save()
        self.assertEqual(self.post().status_code, 200)
        self.assertEqual(mail.outbox[0].to, ["owner@co.test"])

    def test_if_company_email_fails_nothing_is_saved(self):
        with patch("Itinerary.booking.send_company_email", side_effect=OSError("smtp down")):
            r = self.post()
        self.assertEqual(r.status_code, 502)
        self.version.refresh_from_db()
        self.assertEqual(self.version.status, "SENT")

    def test_old_version_or_wrong_link(self):
        self.version.is_current = False
        self.version.save()
        self.assertEqual(self.post().status_code, 409)
        bad = f"/api/itinerary/confirm-booking/{self.req.id}/00000000-0000-0000-0000-000000000000/"
        self.assertEqual(Client().post(bad).status_code, 404)
