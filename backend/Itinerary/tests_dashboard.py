"""
Dashboard statistics (GET /api/itinerary/dashboard-stats/).

Run with:  .venv/bin/python manage.py test Itinerary.tests_dashboard
"""

from decimal import Decimal as D

from rest_framework.test import APIClient

from Itinerary.models import ItineraryPricingSnapshot, ItineraryVersion
from Itinerary.tests import PricingTestCase, make_client_request, make_version
from Users.models import Company, CustomUserModel

URL = "/api/itinerary/dashboard-stats/"


class DashboardStatsTests(PricingTestCase):

    def setUp(self):
        super().setUp()
        self.manager = CustomUserModel.objects.create_user(
            email="m@x.test", password="x-Strong-pass-1", full_name="Maria", role="MANAGER", is_active=True)
        self.staff = CustomUserModel.objects.create_user(
            email="s@x.test", password="x-Strong-pass-1", full_name="Sam", role="STAFF", is_active=True)
        self.company = Company.objects.create(owner=self.manager, name="Co", email="co@x.test")
        self.other = Company.objects.create(name="Other", email="o@x.test")
        self.manager.companies.add(self.company)
        self.staff.companies.add(self.company)

        self.q_open = self.quote(self.company, self.staff, "SENT", "1000")
        self.q_won = self.quote(self.company, self.staff, "ACCEPTED", "2500")
        self.q_lost = self.quote(self.company, self.manager, "REJECTED", "900")
        self.q_draft = self.quote(self.company, self.manager, "DRAFT", "400")
        self.quote(self.other, None, "ACCEPTED", "99999")  # another company: never counted

    def quote(self, company, by, status, total):
        req = make_client_request()
        req.client_requested.company = company
        req.client_requested.save()
        v = make_version(req)
        ItineraryPricingSnapshot.objects.create(version=v, grand_total=D(total))
        ItineraryVersion.objects.filter(pk=v.pk).update(status=status, created_by=by)
        return v

    def get(self, user):
        api = APIClient()
        api.force_authenticate(user)
        res = api.get(URL)
        self.assertEqual(res.status_code, 200)
        return res.json()

    def test_manager_sees_company_figures_only(self):
        d = self.get(self.manager)
        c = d["company"]
        self.assertEqual(c["quotes_total"], 4)
        self.assertEqual(c["open_count"], 2)                 # SENT + DRAFT
        self.assertEqual(c["open_value"], 1400.0)
        self.assertEqual(c["booked_count"], 1)
        self.assertEqual(c["booked_value"], 2500.0)
        self.assertEqual(c["win_rate"], 33)                  # 1 accepted of 3 that reached the guest
        self.assertEqual(d["staff_count"], 1)
        self.assertEqual({s["status"]: s["count"] for s in d["status"]}["REJECTED"], 1)
        self.assertEqual(d["team"][0]["name"], "Sam")        # most booked value first
        self.assertEqual(d["team"][0]["booked_value"], 2500.0)

    def test_staff_gets_own_figures(self):
        d = self.get(self.staff)
        self.assertEqual(d["me"]["quotes_total"], 2)
        self.assertEqual(d["me"]["booked_value"], 2500.0)
        self.assertEqual(d["me"]["win_rate"], 50)
        self.assertEqual(d["company"]["quotes_total"], 4)
        self.assertNotIn("team", d)

    def test_only_current_versions_count(self):
        ItineraryVersion.objects.filter(pk=self.q_won.pk).update(is_current=False)
        d = self.get(self.manager)
        self.assertEqual(d["company"]["quotes_total"], 3)
        self.assertEqual(d["company"]["booked_value"], 0.0)

    def test_needs_sign_in(self):
        self.assertIn(APIClient().get(URL).status_code, (401, 403))
