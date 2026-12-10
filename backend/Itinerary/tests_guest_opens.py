"""
Guest opens of the live quote page (Itinerary/guest_opens.py): counted for guests only.

Run with:  .venv/bin/python manage.py test Itinerary.tests_guest_opens
"""
from datetime import timedelta
from unittest import mock

from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from Itinerary.models import GuestQuoteOpen
from Itinerary.tests import PricingTestCase, make_client_request, make_version
from Users.models import Company, CustomUserModel

SAFARI_ON_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1"


class GuestOpenTests(PricingTestCase):

    def setUp(self):
        super().setUp()
        self.staff = CustomUserModel.objects.create_user(
            email="s@x.test", password="x-Strong-pass-1", full_name="Sam", role="STAFF", is_active=True)
        self.company = Company.objects.create(name="Co", email="co@x.test")
        self.staff.companies.add(self.company)
        req = make_client_request()
        req.client_requested.company = self.company
        req.client_requested.save()
        self.version = make_version(req)
        self.url = f"/api/itinerary/guest-open/{req.id}/{self.version.id}/"

    def open(self, visitor="guest-browser-1", client=None, ua=SAFARI_ON_IPHONE):
        client = client or APIClient()
        return client.post(self.url, {"visitor": visitor}, format="json", HTTP_USER_AGENT=ua).json()

    def test_a_guest_open_is_counted_once_per_30_minutes_per_browser(self):
        self.assertTrue(self.open()["counted"])
        self.assertEqual(self.open()["reason"], "repeat")          # reload
        self.assertTrue(self.open(visitor="guest-browser-2")["counted"])  # another device
        GuestQuoteOpen.objects.update(opened_at=timezone.now() - timedelta(minutes=31))
        self.assertTrue(self.open()["counted"])                     # came back later
        self.assertEqual(self.version.guest_opens.count(), 3)
        self.assertEqual(self.version.guest_opens.first().device, "iPhone · Safari")

    def test_signed_in_team_member_is_not_counted_even_on_the_guest_link(self):
        team = APIClient()
        team.cookies["access_code"] = str(AccessToken.for_user(self.staff))
        self.assertEqual(self.open(client=team)["reason"], "team")
        self.assertEqual(self.version.guest_opens.count(), 0)

    def test_team_member_with_only_the_refresh_cookie_is_not_counted(self):
        team = APIClient()
        team.cookies["access_code"] = "expired-or-broken"
        team.cookies["refresh_code"] = str(RefreshToken.for_user(self.staff))
        self.assertEqual(self.open(client=team)["reason"], "team")

    def test_someone_from_another_company_counts_as_a_guest(self):
        outsider = CustomUserModel.objects.create_user(
            email="o@x.test", password="x-Strong-pass-1", full_name="Olly", role="STAFF", is_active=True)
        outsider.companies.add(Company.objects.create(name="Other", email="ot@x.test"))
        c = APIClient()
        c.cookies["access_code"] = str(AccessToken.for_user(outsider))
        self.assertTrue(self.open(client=c)["counted"])

    def test_pdf_renderer_is_not_counted(self):
        self.assertEqual(self.open(ua="Mozilla/5.0 HeadlessChrome/131.0")["reason"], "pdf")

    def test_no_browser_id_falls_back_to_a_hash(self):
        self.assertTrue(self.open(visitor="")["counted"])
        self.assertEqual(self.open(visitor="<script>")["reason"], "repeat")
        self.assertTrue(self.version.guest_opens.first().visitor.startswith("h-"))

    def test_daily_limit(self):
        with mock.patch("Itinerary.guest_opens.MAX_PER_DAY", 2):
            self.open(visitor="aaaaaaaa1"); self.open(visitor="aaaaaaaa2")
            self.assertEqual(self.open(visitor="aaaaaaaa3")["reason"], "limit")

    def test_unknown_quote_is_404(self):
        r = APIClient().post(f"/api/itinerary/guest-open/{self.version.client_request_id}/{self.staff.id}/", {}, format="json")
        self.assertEqual(r.status_code, 404)

    def test_quotes_list_shows_the_count_and_last_open(self):
        self.open(); self.open(visitor="guest-browser-2")
        c = APIClient()
        c.force_authenticate(self.staff)
        data = c.get("/api/itinerary/list/itinerary/quotes/").json()
        rows = data["results"] if isinstance(data, dict) else data
        opens = rows[0]["versions"][0]["guest_opens"]
        self.assertEqual(opens["count"], 2)
        self.assertIsNotNone(opens["last_opened_at"])
        self.assertEqual(len(opens["recent"]), 2)
